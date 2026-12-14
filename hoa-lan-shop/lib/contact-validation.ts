// Same pattern is used by the server and native form validation.
export const phonePattern=String.raw`\+?(?=(?:[^0-9]*[0-9]){8,15}[^0-9]*$)[0-9\s\(\)\.\-]{8,30}`;
export function validPhone(value:string){return new RegExp('^(?:'+phonePattern+')$','u').test(value);}
