// MOV/M4V conversion, bundled with unmodified Mediabunny 1.66.5 (MPL-2.0).
import { Input, BlobSource, ALL_FORMATS, Output, BufferTarget, Mp4OutputFormat, Conversion, QUALITY_MEDIUM } from 'mediabunny';
export async function convert(file,{signal,onProgress=()=>{}}={}){
 const abort=()=>new DOMException('Conversione annullata','AbortError');
 if(signal?.aborted)throw abort();
 const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS});
 let conversion;const cancel=()=>{void conversion?.cancel().catch(()=>{});};
 signal?.addEventListener('abort',cancel,{once:true});
 try{
  const track=await input.getPrimaryVideoTrack();if(!track)throw Error('Il file non contiene un video.');
  const [w,h,duration]=await Promise.all([track.getDisplayWidth(),track.getDisplayHeight(),input.computeDuration()]);
  if(signal?.aborted)throw abort();
  if(!w||!h||!Number.isFinite(duration)||duration<=0)throw Error('Questo video non è leggibile.');
  if(duration>120)throw Error('Usa una clip fino a 2 minuti per lo sfondo o l’intro.');
  const scale=Math.min(1,1920/Math.max(w,h),1080/Math.min(w,h));
  const width=Math.max(2,Math.floor(w*scale/2)*2),height=Math.max(2,Math.floor(h*scale/2)*2);
  const target=new BufferTarget(),output=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target});
  conversion=await Conversion.init({input,output,video:t=>t.id===track.id?{codec:'avc',width,height,fit:'contain',frameRate:30,quality:QUALITY_MEDIUM,forceTranscode:true,allowTransformationMetadata:false,hardwareAcceleration:'prefer-hardware',keyFrameInterval:2}:{discard:true},audio:{discard:true}});
  if(signal?.aborted){await conversion.cancel();throw abort();}
  if(!conversion.isValid)throw Error('Questo browser non riesce a convertire il video. Apri Kiosk con Safari o Chrome aggiornato.');
  conversion.onProgress=p=>onProgress(Math.min(.99,Math.max(0,p)));
  await conversion.execute();if(signal?.aborted)throw abort();
  if(!target.buffer?.byteLength)throw Error('Conversione non riuscita.');
  if(target.buffer.byteLength>20*1024*1024)throw Error('Il video convertito supera 20 MB. Usa una clip più breve.');
  // Inspect the actual output; a renamed container is not a conversion.
  const blob=new Blob([target.buffer],{type:'video/mp4'}),check=new Input({source:new BlobSource(blob),formats:ALL_FORMATS});
  let codec;try{const video=await check.getPrimaryVideoTrack();codec=await video?.getCodec();}finally{check.dispose();}
  if(codec!=='avc')throw Error('Il video convertito non è compatibile.');
  onProgress(1);return {buffer:target.buffer,width,height,duration,codec};
 }catch(e){if(signal?.aborted)throw abort();throw e;}finally{signal?.removeEventListener('abort',cancel);if(conversion&&conversion.state!=='done')await conversion.cancel().catch(()=>{});input.dispose();}
}
