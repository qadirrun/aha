import type { Candidate, Property } from './cfihos-matcher';
// Symbols are case-sensitive. Unknown symbols are not guessed by fuzzy spelling.
const aliases: Record<string,string> = {
 'mm':'millimetre','cm':'centimetre','m':'metre','km':'kilometre','in':'inch','ft':'foot',
 'kg':'kilogram','g':'gram','mg':'milligram','s':'second','min':'minute','h':'hour',
 'kW':'kilowatt','W':'watt','MW':'megawatt','mW':'milliwatt','kWh':'kilowatt hour',
 'Pa':'pascal','kPa':'kilopascal','MPa':'megapascal','bar':'bar','barG':'bar gauge','barg':'bar gauge','bar(g)':'bar gauge','barA':'bar absolute','bara':'bar absolute','bar(a)':'bar absolute',
 'kPag':'kilopascal gauge','kPaa':'kilopascal absolute','°C':'degree celsius','℃':'degree celsius','°F':'degree fahrenheit','K':'kelvin','rpm':'revolution per minute','%':'percent',
 'm³':'cubic metre','m3':'cubic metre','m³/h':'cubic metre per hour','m3/h':'cubic metre per hour','L/min':'litre per minute','l/min':'litre per minute','kg/h':'kilogram per hour','mm²':'square millimetre','mm2':'square millimetre'
};
export function hasUnit(unit?:string){return !!unit?.trim()&&!['-','—','–','n/a','na'].includes(unit.trim().toLowerCase());}
export function createUnitMatcher(units:Property[]){
 return (unit?:string):Candidate[]=>{
  if(!hasUnit(unit))return [];
  const raw=unit!.trim(); const alias=aliases[raw];
  // Full reference names can be compared case-insensitively; short symbols cannot.
  const name=alias??raw;
  if(!alias&&!/^[a-zA-Z][a-zA-Z ]{3,}$/.test(raw))return [];
  return units.filter(p=>p.name.trim().toLowerCase()===name.toLowerCase()).sort((a,b)=>a.code.localeCompare(b.code)).slice(0,5).map(p=>({...p,score:100,method:alias?'Recognized unit alias':'Exact unit name'}));
 };
}
