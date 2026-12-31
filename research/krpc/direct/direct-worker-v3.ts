import { connect } from 'krpc-v3'
import { startWorker } from './start-worker'

startWorker(3, connect)
