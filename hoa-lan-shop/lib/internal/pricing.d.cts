// Kiểu của module lưu trữ nguyên bản, độc lập mô hình thương mại hiện tại.
type Group='lan'|'chau'|'tt'|'go';
type LaborMode='canh'|'goi';
type Product={id:string;f:Group;name:string;price:number;unit:string;img:string;active:boolean};
type Settings={shopName:string;markup:number;round:number;laborPerPlant:number;laborPackage:number};
type Line={lid:string;qty:number};
type QuoteInput={lines:Record<Group,Line[]>;cong:{mode:LaborMode}};
declare const pricing:{
 groups:Group[];
 validateCatalog(input:unknown):{products:Product[];settings:Pick<Settings,'shopName'|'markup'|'round'|'laborPerPlant'|'laborPackage'>};
 quoteFromCatalog(input:QuoteInput,catalog:{products:Product[];settings:Settings}):{cost:number;sell:number;lanQty:number;cong:{mode:LaborMode};lines:Record<Group,(Line & {name:string;unit:string})[]>};
};
export = pricing;
