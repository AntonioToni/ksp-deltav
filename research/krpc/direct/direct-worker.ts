import { connect } from '@krpc-org/krpc'
import { startWorker } from './start-worker'

startWorker(2, connect)
