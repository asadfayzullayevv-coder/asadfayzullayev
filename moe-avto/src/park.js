// The demo park: models, prices, places. All prices and cars are made up for the prototype.
export const models={
 song:{name:'BYD Song Pro Champion',kind:'comfort',hybrid:true,seats:5,box:'Гибрид',power:'197 л.с.',fuel:'petrol',tank:52,use:5.3,trunk:'520 л',min:2200,hour:89000,day:590000,rent:690000,perkm:690,deposit:2500000,paints:['#174a86','#eceeee','#0b0d11']},
 xceed:{name:'Kia XCeed',kind:'comfort',seats:5,box:'Автомат',power:'160 л.с.',fuel:'petrol',tank:50,use:6.4,trunk:'426 л',min:1900,hour:79000,day:490000,rent:590000,used:34000,perkm:830,deposit:2000000,paints:['#1d4f8f','#e9eae8','#7d1218']},
 model3:{name:'Tesla Model 3',kind:'electro',seats:5,box:'Электро',power:'283 л.с.',fuel:'electro',tank:491,trunk:'561 л',min:2400,hour:99000,day:690000,rent:890000,perkm:160,deposit:4000000,paints:['#e9eae8','#17191d','#8b1016']},
 sprinter:{name:'Mercedes Sprinter',kind:'cargo',seats:3,box:'Механика',power:'143 л.с.',fuel:'diesel',tank:71,use:9.1,trunk:'14 м³',min:2600,hour:109000,day:760000,rent:950000,used:81000,perkm:1190,deposit:3000000,paints:['#eeeeea']},
 concept:{name:'Concept EV',kind:'premium',seats:2,box:'Электро',power:'530 л.с.',fuel:'electro',tank:560,trunk:'210 л',min:4900,hour:219000,day:1690000,rent:2900000,perkm:180,deposit:12000000,paints:['#b9bec5','#a3121a']},
 ferrari:{name:'Ferrari 458 Spider',kind:'premium',seats:2,box:'Робот',power:'570 л.с.',fuel:'petrol',tank:86,use:14.5,trunk:'230 л',rent:9500000,used:18500,perkm:1870,deposit:60000000,paints:['#a90309']}
}
export const metal={'#174a86':.42,'#0b0d11':.35,'#1d4f8f':.35,'#7d1218':.35,'#17191d':.4,'#8b1016':.35,'#b9bec5':.55,'#a3121a':.5}
const pics=import.meta.glob('./pics/*.webp',{eager:true,query:'?url',import:'default'})
export const picture=(id,paint)=>Object.entries(pics).find(([k])=>k.endsWith('/'+id+(id==='ferrari'?'':'-'+paint.slice(1))+'.webp'))?.[1]??''
export const kinds={all:'Все',comfort:'Комфорт',electro:'Электро',cargo:'Грузовой',premium:'Премиум'}
export const home=[69.2509,41.3159]
// model, paint, lon, lat, charge %, plate
export const shared=[
 ['xceed',0,69.2532,41.3143,82,'01A318KA'],['model3',0,69.2478,41.3128,91,'01B204EV'],['song',1,69.2571,41.3168,47,'01C771MA'],['sprinter',0,69.2441,41.3178,64,'01D905TA'],
 ['model3',1,69.2628,41.3118,73,'01E116EV'],['concept',0,69.2489,41.3192,88,'01F001CC'],['xceed',2,69.2375,41.3239,58,'01H452BA'],['model3',2,69.2359,41.3140,39,'01K640EV'],
 ['song',0,69.2712,41.3105,95,'01L238DA'],['model3',0,69.2790,41.3143,66,'01M530EV'],['concept',1,69.2822,41.3090,79,'01N002CC'],['sprinter',0,69.2861,41.2937,83,'01O417TA'],
 ['xceed',1,69.2739,41.3023,34,'01P886FA'],['model3',1,69.2662,41.3208,85,'01Q774EV'],['xceed',2,69.2905,41.3148,71,'01R059GA'],['song',2,69.2468,41.3025,62,'01S613HA'],
 ['model3',2,69.2496,41.2972,54,'01T298EV'],['song',0,69.2622,41.2968,90,'01U165JA'],['sprinter',0,69.2318,41.3262,51,'01V702TA'],['xceed',2,69.2812,41.3240,44,'01X349LA'],
 ['model3',0,69.2948,41.3065,97,'01Y851EV'],['concept',0,69.2697,41.3158,60,'01Z003CC']
].map(([model,p,lon,lat,level,plate],id)=>({id,model,paint:models[model].paints[p],lon,lat,level,plate}))
export const places=[
 ['Сквер Амира Темура',69.2797,41.3113,'trees'],['Базар Чорсу',69.2350,41.3262,'store'],['Северный вокзал',69.2868,41.2925,'train'],['Театр Навои',69.2717,41.3092,'landmark'],
 ['Magic City',69.2451,41.3036,'castle'],['Tashkent City Mall',69.2523,41.3158,'store'],['NEXT Mall',69.2490,41.2984,'store'],['Отель «Узбекистан»',69.2824,41.3113,'bed'],['Экопарк Бабура',69.2955,41.3097,'trees'],['Стадион «Пахтакор»',69.2603,41.3155,'landmark']
]
export const offices=[['ANORBANK, Tashkent City',69.2500,41.3167,'Круглосуточно'],['Северный вокзал',69.2868,41.2925,'06:00–23:00'],['Сквер Амира Темура',69.2797,41.3113,'08:00–22:00'],['Парк Бабура',69.2535,41.2905,'08:00–22:00']]
export const stations=[['Tatneft',69.2347,41.3153],['Лукойл',69.2529,41.3135],['Intrans Oil',69.2297,41.3173]]
export const zone=[[69.2285,41.3300],[69.2420,41.3335],[69.2580,41.3328],[69.2700,41.3340],[69.2850,41.3318],[69.2962,41.3250],[69.2975,41.3120],[69.2965,41.3010],[69.2890,41.2895],[69.2700,41.2905],[69.2480,41.2895],[69.2290,41.3000]]
// Points for the map layers, made up for the prototype.
export const cams=[[69.2560,41.3172,60],[69.2415,41.3140,70],[69.2697,41.3158,60],[69.2790,41.3143,60],[69.2496,41.2972,70],[69.2861,41.2937,50],[69.2375,41.3239,70],[69.2662,41.3208,60],[69.2905,41.3148,60]]
export const chargers=[['Tashkent City',69.2523,41.3150,120,3],['Magic City',69.2451,41.3042,60,2],['Сквер',69.2790,41.3120,60,0],['Вокзал',69.2868,41.2930,120,4],['Чорсу',69.2360,41.3255,22,1]]
