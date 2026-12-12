import {ConfigurationError,priceConfiguration} from './configuration';
import {applyRecipePrice} from './shared/recipe-adjustment.cjs';
import type {Recipe,Product,Settings,PotBaseRule} from './types';
type Catalog={products:Product[];settings:Settings;baseRules:PotBaseRule[]};
export function priceRecipe(items:unknown,recipe:Recipe|undefined,d:Catalog,requirePot=false){
 const current=priceConfiguration(items,d.products,d.settings,d.baseRules,recipe?.laborMode||d.settings.defaultLaborMode,requirePot||!!recipe);
 if(!recipe)return {...current,recipePricing:undefined};
 const baseline=priceConfiguration(recipe.items,d.products,d.settings,d.baseRules,recipe.laborMode,true);
 return applyRecipePrice(current,baseline,recipe,d.products,message=>{throw new ConfigurationError(message);});
}
