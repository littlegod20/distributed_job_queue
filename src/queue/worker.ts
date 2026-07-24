import { getPool } from "../db"
import { Job, JobStatus } from "../types"


export const jobTypeHandler = (job:Job) => {
    switch (job.job_type){
        case 'send_email':
            console.log('processing email job')
            return true
            // throw new Error('Testing Email failed')
        case 'generate_pdf':
            console.log('processing pdf generation job')
            return true
        default:
            console.log('processing default job')
            return true
    } 
}

export const processNextJob = async (workerId:number) => {
    const pool = getPool()
    const client = await pool.connect()
    
    await client.query('BEGIN')
    const result = await client.query(
        `
        SELECT * FROM jobs
        WHERE status = 'pending'
        AND schedule_at <= NOW()
        ORDER BY priority  DESC, created_at  ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
        `
    )
    
    const job = result.rows[0]
    try {
        
        if (job){
            console.log(`Worker ${workerId} processing job ${job.id}`)
            
            await client.query(
                `
                UPDATE jobs 
                SET status = $1
                WHERE id=$2
                `,
                [JobStatus.PROCESSING, job.id]
            )
            
            await client.query('COMMIT')

            jobTypeHandler(job)

            /**
                reason behind this design decision:
                Open a connection for job status update to processing,
                release it immediately to make available to other workers.
                After this current worker is done processing
                the jobHandler above open another connection to udpate the job to completed and release connection again.
            **/

           
           await client.query('BEGIN')
           await client.query(
                `
                UPDATE jobs 
                SET status = $1
                WHERE id=$2
                `,
                [JobStatus.COMPLETED, job.id]
            )

            await client.query('COMMIT')
        
        }

        if(!job){
            await client.query('ROLLBACK')
        }

    } catch (error) {
        console.error('Failed to process job')
        await client.query('ROLLBACK')
        const newRetries = job.retries + 1
        const delaySeconds = 2 ** newRetries // delay for exponential fallback
        if(newRetries <= job.max_retries){
            await client.query(
                `
                UPDATE jobs 
                SET status = $1, retries = $2, schedule_at = NOW() + (interval '1 second' * $3)
                WHERE id=$4
                `,
                [JobStatus.PENDING, newRetries, delaySeconds, job.id]
            )
        } else {
            await client.query(
                `
                UPDATE jobs 
                SET status = $1
                WHERE id=$2
                `,
                [JobStatus.FAILED, job.id]
            )
        }
        
    } finally{
        client.release()
    }
}


export const startWorker = (workerId:number) => {
    try {
        const poll = async ()=>{
            await processNextJob(workerId)
            setTimeout(poll, Number(process.env.POLL_DELAY))
        }
        return poll()
    } catch (error) {
        console.error('Failed to poll next job')
    }
}

