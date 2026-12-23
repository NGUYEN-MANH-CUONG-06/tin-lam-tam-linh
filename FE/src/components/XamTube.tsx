import { useId } from "react";

const finishes = {
  bamboo: ["#49200e","#a55820","#f5c676","#d09542","#a6571d","#50200d"],
  brass: ["#582804","#d48a28","#fff1a8","#d29935","#ffdc77","#723909"],
  red: ["#390d0a","#8c1716","#ce4030","#a51d18","#721211","#390b09"],
  slat: ["#753813","#d79947","#ffe2a3","#e7ae61","#c38236","#814018"],
};

export function XamTube({ shaking, result }: { shaking: boolean; result?: string }) {
  const uid = useId().replace(/:/g, "");
  const paint = (key: string) => `url(#${uid}-${key})`;
  return (
    <svg aria-hidden="true" viewBox="0 0 230 320" className="pointer-events-none h-64 sm:h-72 w-auto overflow-visible">
      <defs>
        {Object.entries(finishes).map(([key, colors]) => (
          <linearGradient id={uid+"-"+key} key={key}>
            {colors.map((color,i) => <stop key={i} offset={[0,.09,.32,.58,.87,1][i]} stopColor={color} />)}
          </linearGradient>
        ))}
        <radialGradient id={uid+"-shadow"}>
          <stop stopColor="#351307" stopOpacity=".58"/><stop offset="1" stopColor="#492006" stopOpacity="0"/>
        </radialGradient>
        <pattern id={uid+"-grain"} width="31" height="164" patternUnits="userSpaceOnUse">
          {Array.from({length:12},(_,i) => <path key={i} d={`M${i*2.6} 0 q${i%3-1} 42 0 80 t0 84`} stroke={i%3?"#622405":"#fff4bc"} strokeWidth={i%4*.26+.25} opacity=".24" strokeDasharray={`${13+i*5} ${4+i}`}/>)}
        </pattern>
      </defs>
      <ellipse cx="115" cy="299" rx="103" ry="20" fill={paint("shadow")}/>
      <ellipse cx="115" cy="123" rx="78" ry="18" fill="#381507" stroke={paint("brass")} strokeWidth="6"/>
      {[67,89,78,101,91,96,85,97,76,88,70,81,91].map((height,i)=>{
        const main = i===12;
        const k = main ? 0 : (i%2 ? 1 : -1)*(6-Math.floor(i/2));
        const w = main ? 24 : 14;
        return (
          <g key={i} transform={`translate(${115+k*10} ${129-Math.abs(k)}) rotate(${k*1.95})`}>
            <g className={main && result ? "tltl-rise" : shaking && !main ? "tltl-slat" : undefined}
              style={main ? {transform:`translateY(${result?-36:shaking?-15:0}px)`,transition:result ? "none" : "transform 240ms ease-out"} : {animationDelay: `${(i*17)%45}ms`}}>
              <g transform={`translate(${-w/2} ${-height})`}>
                <rect width={w} height={height+52} rx="3" fill={paint("slat")} stroke="#6f3414"/>
                <rect width={w} height={height+52} rx="3" fill={paint("grain")}/>
                <rect width={w} height="32" rx="2" fill={paint("red")} stroke="#621511"/>
                <path d={`M1 3h${w-2} M0 28h${w} M0 32h${w}`} stroke="#ffda83" opacity=".85"/>
                <path transform={`translate(${w/2} 16)`} d="M0 -6Q1 -1 4 0Q1 1 0 6Q-1 1 -4 0Q-1 -1 0 -6" fill="#ffdf88"/>
                {main && result && <text className="tltl-number" x="12" y="53" textAnchor="middle" fontSize={result.length>2?12:16} fontWeight="bold" fill="#66120c">{result}</text>}
              </g>
            </g>
          </g>
        );
      })}
      {["bamboo","grain"].map(key=><path key={key} d="M37 122Q115 151 193 122L188 288C187 310 43 310 42 288Z" fill={paint(key)}/>)}
      {[122,264].map((y,i)=><g key={y} transform={`translate(${i?42:35} ${y}) scale(${i ? .9125 : 1} 1)`}>
        <path d="M0 0Q80 32 160 0V29Q80 60 0 29Z" fill={paint("red")} stroke="#5c2710"/>
        {[0,29].map(d=><path key={d} d={`M0 ${d}q80 31 160 0`} fill="none" stroke={paint("brass")} strokeWidth="5" strokeLinecap="round"/>)}
        <path d="M2 6Q80 36 158 6M2 23Q80 53 158 23" fill="none" stroke="#ffd687" opacity=".72"/>
        <text x="80" y="32" fill="#ffdf91" textAnchor="middle" fontFamily="serif" fontSize="11" letterSpacing="2">{i?"✦ AN LẠC ✦":"✦ AN NHIÊN ✦"}</text>
      </g>)}
      <g transform="translate(115 222)">
        <circle r="50" fill="#ffe8ac" fillOpacity=".24" stroke="#78401c"/>
        <circle r="47" fill="none" stroke="#ffe3a1"/>
        <text y="8" textAnchor="middle" fill="#3a160d" fontFamily="Georgia,serif" fontSize="39" fontStyle="italic" fontWeight="bold">Tâm</text>
        <path d="M-25 20Q0 15 26 19Q-4 19 -25 22Z" fill="#642a12"/>
        <path d="M0 -29l4 -5 -4 -5 -4 5Z" fill="#8b1c12"/>
      </g>
    </svg>
  );
}
