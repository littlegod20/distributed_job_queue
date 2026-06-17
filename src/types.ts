export enum JobStatus {
    PROCESSING = 'processing',
    COMPLETED = 'completed',
    FAILED =  'failed',
    PENDING = 'pending',
    CANCELLED = 'cancelled'
}

export type Job = {
    id:string,
    job_type:string
    payload: object
    status: JobStatus
    retries: number
    max_retries: number
    scheduled_at: Date
}