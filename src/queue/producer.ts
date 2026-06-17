import { getPool } from "../db";

export async function enqueue(jobType:string, priority:number, payload: object):Promise<void>{
    try {
        console.log(`enqueuing job with type: ${jobType}...`)
        const pool = getPool()
        await pool.query('INSERT INTO jobs (job_type, priority, payload) VALUES ($1, $2, $3)', [jobType,priority, payload])
    } catch (error) {
        console.error('Error enqueuing job:', error)
    }
}