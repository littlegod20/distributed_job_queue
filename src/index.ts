import express, { NextFunction, Request, Response } from 'express'
import { startWorker } from './queue/worker'
import { connectDB } from './db'
import { enqueue } from './queue/producer'
import { config } from 'dotenv'
import router from './routes/jobs'

config()

const jobTests = [
    {
        type: 'send_email',
        payload:{
            subject:'Email to Theophilus',
            from: 'theophilusfrimpong17@gmail.com',
            to:'asante@gmail.com',
            content:'Hello how are you doing?'
        }
    },
    {
        type: 'generate_pdf',
        payload:{
            title: 'Invoice for April 2026',
            content: '<body><h1>this is a test for pdf generated html content</h1></body>'
        }
    }
]

const createApp = async ()=>{
    const app = express()

    app.use(express.json())

    //connect database
    await connectDB()

    // enqueue test jobs
    for (let i=0; i<100; i++){
        await enqueue(jobTests[i % jobTests.length].type, Math.floor(Math.random() * 3), jobTests[i % jobTests.length].payload)
    }

    // start worker
    startWorker(1)
    startWorker(2)
    startWorker(3)

    app.use('/api',router)
    
    app.use((err:Error, req:Request, res:Response, next:NextFunction)=>{
        res.status(500).json({message:`Something unexpected happened: ${err}`})
    })

    app.listen(3000, ()=>{
        console.log(`Listening on port 3000`)
    })


}

createApp()