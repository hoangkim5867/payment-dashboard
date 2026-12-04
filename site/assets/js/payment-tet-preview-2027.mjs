/* CLEAN RESET: keep the public integration API stable; no preview UI during rebuild. */
export function createPaymentTetPreview(){
 return Object.freeze({sync(){},clear(){},isActive:()=>false});
}
