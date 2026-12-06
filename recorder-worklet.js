class TactRecorder extends AudioWorkletProcessor {
 constructor(){super();this.chunk=new Float32Array(2048);this.used=0;this.running=true;this.port.onmessage=e=>{if(e.data==='stop'){this.running=false;this.flush();this.port.postMessage({done:true})}}}
 flush(){if(this.used){const data=this.chunk.slice(0,this.used);this.port.postMessage({samples:data},[data.buffer]);this.used=0}}
 process(inputs){if(!this.running)return false;const channels=inputs[0];if(channels?.length){for(let i=0;i<channels[0].length;i++){let v=0;for(const channel of channels)v+=channel[i];this.chunk[this.used++]=v/channels.length;if(this.used===this.chunk.length)this.flush()}}return true}
}
registerProcessor('tact-recorder',TactRecorder);
