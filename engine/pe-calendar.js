/* SPDX-License-Identifier: MPL-2.0 */
// The pinned upstream one-day transition is appended by patch_engine.py.
// It is used by both native longLoop and this detached offline planner.
const mod=(n,m)=>((n%m)+m)%m;
const int=Number.isSafeInteger;
export function planCalendarInterval(g,days,{random,darkness}={}){
    const cal=g?.city?.calendar, city=g?.city, race=g?.race;
    if(!int(days)||days<0||days>100000||!cal||!race||!Array.isArray(city.ptrait)||
       !int(cal.day)||cal.day<0||!int(cal.year)||cal.year<0||
       !int(cal.orbit)||cal.orbit<6||cal.day>cal.orbit||
       !int(g.stats?.days)||g.stats.days<0||
       ![city.sun,city.cold,city.hot].every(v=>int(v)&&v>=0)||
       !int(cal.moon)||cal.moon<0||cal.moon>27||
       ![0,1,2].includes(cal.temp)||![-1,0,1,2].includes(cal.weather)||
       city.ptrait.includes('kamikaze'))return {ok:false,reason:'unsupported-calendar'};
    if(race.species==='protoplasm')return {ok:false,reason:'evolution-calendar'};
    if(cal.day===0||days===0)return {ok:true,days:0,calendar:{...cal},sun:city.sun,cold:city.cold,hot:city.hot,statsDays:g.stats.days,rainbowActive:race.rainbow_active,method:'inactive',transitions:[]};
    if(!int(g.stats.days+days)||!int(cal.year+Math.floor((cal.day-1+days)/cal.orbit)))return {ok:false,reason:'calendar-overflow'};
    const fixed=!!(race.cataclysm||race.orbit_decayed);
    // In a fixed environment upstream never rolls weather and counters reset.
    // The calendar may be advanced directly without even looping over days.
    if(fixed){
        const index=cal.day-1+days;
        return {ok:true,days,calendar:{...cal,day:index%cal.orbit+1,year:cal.year+Math.floor(index/cal.orbit),season:-1,wind:0,temp:1,weather:-1,
            moon:race.orbit_decayed?cal.moon:mod(cal.moon+(city.ptrait.includes('retrograde')?-days:days),28)},
            sun:0,cold:0,hot:0,statsDays:g.stats.days+days,rainbowActive:race.rainbow_active,method:'fixed-environment',transitions:[]};
    }
    if(typeof random!=='function'||(race.darkness&&typeof darkness!=='function'))return {ok:false,reason:'isolated-random-source-required'};
    // Isolated inputs: never consume the live game's random stream when planning.
    // Caller owns the RNG and must not commit across interleaved gameplay events.
    const state={city:{calendar:{...cal},ptrait:[...city.ptrait],biome:city.biome,sun:city.sun,cold:city.cold,hot:city.hot},
        race:{...race},stats:{days:g.stats.days}};
    const deps={orbitLength:()=>state.city.calendar.orbit,random,darkness};
    const transitions=[];
    try{
        for(let i=1;i<=days;i++){
            const before=state.city.calendar;
            const key=[before.season,before.weather,before.temp,before.wind].join(',');
            advanceCalendarDay(state,deps);
            const after=state.city.calendar;
            if(key!==[after.season,after.weather,after.temp,after.wind].join(','))
                transitions.push({dayOffset:i,season:after.season,weather:after.weather,temp:after.temp,wind:after.wind});
        }
    }catch(error){return {ok:false,reason:'calendar-transition-failed: '+String(error.message||error)};}
    return {ok:true,days,calendar:state.city.calendar,sun:state.city.sun,cold:state.city.cold,hot:state.city.hot,statsDays:state.stats.days,rainbowActive:state.race.rainbow_active,method:'daily-weather',transitions};
}
