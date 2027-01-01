import {neon} from '@neondatabase/serverless';
import {atender} from '../lib/banco.js';
export default async function handler(req,res){
  if(req.method!=='POST')return res.status(405).end();
  try{
    const url=process.env.DATABASE_URL||process.env.LOBISOMEM_NEON_DATABASE_URL;
    if(!url)throw new Error('Banco não configurado: conecte o Neon na Vercel e faça o deploy de novo');
    res.status(200).json(await atender(req.body??{},neon(url)));
  }catch(e){console.error(e);res.status(200).json({erro:e.message})}
}
