export type Balance={tier:"FREE"|"TAM_AN";limit:number;remaining:number;pending:number;resetInMs:number};
export function parseBalance(input:unknown):Balance{
 const v=input as Balance;
 if(!v || !["FREE","TAM_AN"].includes(v.tier) || v.limit!==(v.tier==="FREE"?1:10)
   || ![v.remaining,v.pending,v.resetInMs].every(Number.isSafeInteger)
   || v.remaining<0 || v.pending<0 || v.remaining+v.pending>Math.max(v.limit,v.pending)
   || v.resetInMs<1 || v.resetInMs>86400000)throw new Error("Invalid balance");
 return v;
}
