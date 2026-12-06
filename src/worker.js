import {importMetadata} from './import-metadata.js';
import {decodeFile} from './parser.js';
self.onmessage=async({data})=>{try{const blocks=await decodeFile(data);self.postMessage({blocks,metadata:importMetadata(blocks)})}catch(e){self.postMessage({error:e.message})}};
