import { Request, Response, Router } from "express";
import { getPool } from "../db";
import { JobStatus } from "../types";

const router = Router()

router.get('/jobs', async (req:Request, res:Response)=>{
    const pool = getPool()
    const {status} = req.query
    let query;
    
    if (status){
        query = await pool.query(
            `
            SELECT * FROM jobs
            WHERE status=$1
            ORDER BY priority DESC, created_at ASC
            `, [status]
        )

    } else{
        query = await pool.query(
            `
            SELECT * FROM jobs
            ORDER BY priority DESC, created_at ASC
            `
        )
    }

    res.status(200).json(query.rows)
})

router.get('/jobs/:id', async (req:Request, res:Response)=>{
    const pool = getPool()
    const {id} = req.params

    const query = await pool.query(
        `
        SELECT * FROM jobs
        WHERE id=$1
        `,
        [id]
    )

    if (query.rows[0]){
        res.status(200).json(query.rows[0])
    } else{
        res.status(404).json({message:'Job not found'})
    }
})

router.post('/jobs/:id/retry', async (req:Request, res:Response)=>{
    const pool = getPool()
    const {id} = req.params

   const query= await pool.query(
        `
        UPDATE jobs
        SET status=$1, retries=$2, schedule_at=NOW()
        WHERE id=$3
        RETURNING *
        `,
        [JobStatus.PENDING, 0, id]
    )

    if (query.rows[0]){
        res.status(200).json({message:'Job resetted to retry'})
    } else{
        res.status(404).json({message:'Job not found'})
    }
})

router.post('/jobs/:id/cancel', async (req:Request, res:Response)=>{
    const pool = getPool()
    const {id} = req.params

    const job = await pool.query(
        `SELECT * FROM jobs WHERE id=$1`, [id]
    )

    if(!job.rows[0]){
        return res.status(404).json({message:'Job not found'})  
    }

    if (job.rows[0].status !== JobStatus.PENDING){
        return res.status(400).json({message:'Only pending jobs can be cancelled'})
    }

    const query = await pool.query(
        `
        UPDATE jobs
        SET status=$1
        WHERE id=$2
        RETURNING *
        `,
        [JobStatus.CANCELLED, id]
    )

    if(query.rows[0]){
        res.status(200).json({message:'Job cancelled'})
    } else{
        res.status(404).json({message:'Job not found'})
    }
})

export default router