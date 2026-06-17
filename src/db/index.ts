import { Pool } from "pg"

let pool: Pool | null

export const connectDB = async () => {
    pool = new Pool({
     connectionString: process.env.DATABASE_URL
    }) 

    try {
        const client = await pool.connect()
        client.release()
        console.log('Database connect successfully')
    } catch (error) {
        console.error('Database connection failed:', error)
        process.exit(1)
    }
}

export const getPool = () => {
    if (!pool) throw new Error('Database not connected')
    return pool
}