const DB_NAME="handrail-device-keys";
const STORE="private-keys";
function openDb():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(DB_NAME,1);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE)};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
 });
}
export async function createAndStoreDeviceKey(facilityId:string){
 if(!crypto.subtle||!indexedDB)throw new Error("This browser does not support secure device-key storage.");
 const pair=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},false,["deriveBits"]);
 const publicKey=await crypto.subtle.exportKey("jwk",pair.publicKey);
 const canonical=JSON.stringify({crv:publicKey.crv,kty:publicKey.kty,x:publicKey.x,y:publicKey.y});
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(canonical));
 const fingerprint=btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"");
 const db=await openDb();
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).put(pair.privateKey,facilityId+":"+fingerprint);
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);
 });
 db.close();
 return {publicKey,fingerprint};
}
export async function deleteStoredDeviceKey(facilityId:string,fingerprint:string){
 const db=await openDb();
 await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).delete(facilityId+":"+fingerprint);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)});
 db.close();
}
