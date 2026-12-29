const pages = [
  "Residential rental agreement\n\n1. The monthly rent is INR 12,000.\n2. The security deposit of INR 30,000 is fully refundable upon vacating.\n3. Rent increases by 8% on each anniversary of the agreement.",
  "Additional conditions\n\n4. If the tenant leaves during the first six months, the entire security deposit is forfeited.\n5. The tenant must give written notice before leaving. The notice period will be decided by the landlord."
];
const copy = {
 English: ["The deposit is described as fully refundable, but leaving within six months could cost you the entire ₹30,000.","Return the deposit after deducting only documented costs. Give the tenant an itemised statement.","The landlord can set the notice period later, so you cannot plan your move or estimate extra rent.","Either party may end the agreement with 30 days’ written notice."],
 Hindi: ["पहले पन्ने पर पूरी जमा राशि लौटाने की बात है, लेकिन छह महीने से पहले घर छोड़ने पर पूरे ₹30,000 जा सकते हैं।","केवल दस्तावेज़ों से साबित खर्च काटकर शेष जमा राशि लौटाएँ और कटौतियों का विवरण दें।","मकान मालिक बाद में नोटिस की अवधि तय कर सकता है। इसलिए अतिरिक्त किराये का अनुमान लगाना मुश्किल है।","दोनों पक्ष 30 दिन का लिखित नोटिस देकर समझौता समाप्त कर सकते हैं।"],
 Gujarati: ["પહેલા પાને ડિપોઝિટ પૂરેપૂરી પરત આપવાનું લખ્યું છે, પણ છ મહિના પહેલાં ઘર છોડો તો આખા ₹30,000 ગુમાવી શકો છો.","પુરાવા સાથેના ખર્ચ જ કાપીને બાકીની ડિપોઝિટ પરત આપવી અને કપાતની વિગતો આપવી.","મકાનમાલિક નોટિસની મુદત પછીથી નક્કી કરી શકે છે, એટલે વધારાના ભાડાનો અંદાજ લગાવવો મુશ્કેલ છે.","બંને પક્ષો 30 દિવસની લેખિત નોટિસ આપીને કરાર સમાપ્ત કરી શકે છે."]
};
const sides = {
 English: [["Notice","Must give written notice","Decides how long the notice is"],["Leaving in the first six months","Lose the whole deposit","Keeps ₹30,000"],["Rent","Pay 8% more every year","Gets the increase automatically"],["Leaving after six months","Get the full deposit back","Must refund it"]],
 Hindi: [["नोटिस","लिखित नोटिस देना होगा","नोटिस की अवधि तय करता है"],["पहले छह महीने में घर छोड़ना","पूरी जमा राशि जाएगी","₹30,000 रख सकता है"],["किराया","हर साल 8% ज़्यादा देना होगा","बढ़ोतरी अपने आप मिलती है"],["छह महीने बाद घर छोड़ना","पूरी जमा राशि वापस मिलेगी","जमा राशि लौटानी होगी"]],
 Gujarati: [["નોટિસ","લેખિત નોટિસ આપવી પડે","નોટિસની મુદત નક્કી કરે છે"],["પહેલા છ મહિનામાં ઘર છોડવું","આખી ડિપોઝિટ જાય","₹30,000 રાખી શકે"],["ભાડું","દર વર્ષે 8% વધુ આપવું પડે","વધારો આપોઆપ મળે છે"],["છ મહિના પછી ઘર છોડવું","આખી ડિપોઝિટ પાછી મળે","ડિપોઝિટ પરત આપવી પડે"]]
};
export function sample(language){
 const proof=[[2,3],[2,2],[1,4],[1,3]];
 const [a,b,c,d]=copy[language];
 return {pages,balance:sides[language].map(([topic,you,other],i)=>({topic,you,other,favours:i===3?"you":"other",page:proof[i][0],quote:pages[proof[i][0]-1].split("\n")[proof[i][1]].slice(3)})),money_terms:{monthly_rent:12000,security_deposit:30000,lock_in_months:6,escalation_pct:8,escalation_every_months:12,deposit_forfeited_on_early_exit:true,remaining_rent_payable_on_early_exit:false},clauses:[
 {clause_id:"2 / 4",category:"Deposit",risk_level:"High",financial_exposure_inr:30000,contradiction:true,plain_language_summary:a,suggested_redline:b,evidence:[{page:1,quote:pages[0].split("\n")[3].slice(3)},{page:2,quote:pages[1].split("\n")[2].slice(3)}]},
 {clause_id:"5",category:"Notice period",risk_level:"Medium",financial_exposure_inr:null,contradiction:false,plain_language_summary:c,suggested_redline:d,evidence:[{page:2,quote:pages[1].split("\n")[3].slice(3)}]}
 ]};
}
