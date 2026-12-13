import React from 'react'
import {bounds} from './model'

const paths = {
  Select:'M5 3l15 10-7 1-4 7z',
  Pan:'M7 12V6a1.5 1.5 0 013 0v5-7a1.5 1.5 0 013 0v7-6a1.5 1.5 0 013 0v7-4a1.5 1.5 0 013 0v7a7 7 0 01-13 3l-3-6q0-3 4 0Z',
  Pen:'M4 20l1-5L17 3l4 4L9 19zM14 6l4 4',
  Rectangle:'M6 4h12q2 0 2 2v12q0 2-2 2H6q-2 0-2-2V6q0-2 2-2Z',
  Ellipse:'M21 12a9 9 0 11-18 0 9 9 0 0118 0',
  Arrow:'M4 20L20 4M7 4h13v13',
  Text:'M4 8V5h16v3M12 5v15m-4 0h8',
  Eraser:'M4 16l10-12 7 6-9 10H8zM8 11l8 7M12 20h9',
  Undo:'M10 5l-6 6 6 6M4 11h10q7 0 7 8',
  Redo:'M14 5l6 6-6 6M20 11H10q-7 0-7 8',
  Export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  Fit:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  Delete:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  New:'M4 12h16M12 4v16', Minus:'M4 12h16',
  browser:'M2 4h20v16H2zM2 9h20M5 6.5h.3m3 0h.3',
  server:'M2 3h20v7H2zM2 14h20v7H2zM6 6h1M6 17h1',
  db:'M3 6a9 3.5 0 1018 0 9 3.5 0 10-18 0v12c0 5 18 5 18 0V6M3 12c0 5 18 5 18 0'
}
export function Icon({name,size=20}){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}

export function Art({item:s}){
  const {x,y,dx,dy,width,color,kind}=s
  const b=bounds(s)
  const font='Segoe Print, Comic Sans MS, cursive'
  const stroke={stroke:color,strokeWidth:width,fill:'transparent'}
  if(kind==='Text') return <text x={x} y={y} fontFamily={font} fontWeight="bold" fontSize={s.size} fill={color}>{s.text}</text>
  if(kind==='Card') return <g transform={`translate(${x} ${y})`} color={color}>
    <path {...stroke} fill={s.fill} d="M14 1 Q78 -2 149 1 Q160 1 160 13 L159 93 Q159 105 146 105 Q82 103 11 106 Q0 106 0 94 L1 13 Q1 0 14 1Z"/>
    <g transform="translate(63 16)"><Icon name={s.icon} size={34}/></g>
    <text x="80" y="80" fontSize={Math.min(19,220/s.text.length)} fill={color} fontWeight="bold" textAnchor="middle" fontFamily={font}>{s.text}</text>
  </g>
  if(kind==='Rectangle') return <rect {...b} {...stroke} rx="7"/>
  if(kind==='Ellipse') return <ellipse {...stroke} cx={x+dx/2} cy={y+dy/2} rx={b.width/2} ry={b.height/2}/>
  const length=Math.hypot(dx,dy)
  const tip=Math.min(length/2,10+width*2)
  const arrow=kind==='Arrow'
  const d=arrow ? `M0 0H${length}l-${tip} -${tip/2}M${length} 0l-${tip} ${tip/2}` : s.d
  return <g transform={`translate(${x} ${y}) rotate(${arrow?Math.atan2(dy,dx)*180/Math.PI:0})`}>
    <path d={d} stroke="transparent" strokeWidth={Math.max(14,width)} fill="none"/>
    <path d={d} stroke={color} strokeWidth={width} fill="none"/>
  </g>
}
