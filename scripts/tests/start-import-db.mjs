import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import {mkdirSync} from 'node:fs';
mkdirSync('data/import-validation',{recursive:true});const db=new PGlite('data/import-validation');await db.waitReady;const server=new PGLiteSocketServer({db,port:5440,host:'127.0.0.1',maxConnections:10});await server.start();console.log('ISOLATED_IMPORT_TEST_DATABASE_READY');
