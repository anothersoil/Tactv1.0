const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
function crc32(data){let c=0xffffffff;for(const b of data){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
function chunk(type,data){const t=Buffer.from(type),n=Buffer.alloc(4),crc=Buffer.alloc(4);n.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([n,t,data,crc])}
function icon(size){const raw=Buffer.alloc((size*4+1)*size);for(let y=0;y<size;y++)for(let x=0;x<size;x++){
 const u=x/size,v=y/size;let color=[39,134,117,255];
 const roundRect=(l,t,r,b,k)=>{const dx=Math.max(l+k-u,0,u-r+k),dy=Math.max(t+k-v,0,v-b+k);return u>=l&&u<=r&&v>=t&&v<=b&&dx*dx+dy*dy<=k*k};
 if(roundRect(.19,.19,.81,.73,.12)||(u>.27&&u<.42&&v>.68&&v<.83-(u-.27)*.6))color=[255,255,255,255];
 if((u>.34&&u<.66&&v>.34&&v<.38)||(u>.41&&u<.59&&v>.28&&v<.31)||(u>.38&&u<.62&&v>.415&&v<.445)||(u>.38&&u<.62&&v>.475&&v<.505)||((u>.38&&u<.62&&v>.54&&v<.65)&&!(u>.415&&u<.585&&v>.572&&v<.618)))color=[39,134,117,255];
 const i=y*(size*4+1)+1+x*4;raw.set(color,i);
 }const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}
const dest=path.resolve(__dirname,'../assets/app');fs.mkdirSync(dest,{recursive:true});for(const size of [180,192,512])fs.writeFileSync(path.join(dest,'icon-'+size+'.png'),icon(size));
