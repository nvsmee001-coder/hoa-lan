import type {Recipe,Product,RecipePriceSummary} from '../types';
import type {priceConfiguration} from '../configuration';
type Result=ReturnType<typeof priceConfiguration>;
export function applyRecipePrice(current:Result,baseline:Result,recipe:Recipe,products:Product[],stop?:(message:string)=>never):Result & {recipePricing?:RecipePriceSummary;calculation:Result['calculation'] & {formulaTotal:number;recipe:{snapshot:Recipe;basePrice:number;baselineFormulaTotal:number;adjustment:number;modified:boolean;baseline:Result['calculation']}}};
