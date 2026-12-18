// sky, fog colour and density, lane lighting, deck, surface, architecture,
 // cloud coverage, bend amplitude, elevation, sunlight, sky rotation in degrees
export const themes=[
 [9,0xffeed5,6,0xff8326,0x52667b,'ceramic','arch',1,16,5,0xffe4bb,0],
 [9,0xc3e4ff,6,0x14eaff,0x9cb9ce,'rib','wing',1,24,8,0xf6ffff,0],
 [0,0xffbb62,8,0xffce50,0x765144,'grid','pillar',.92,20,4,0xff9b40,-12],
 [6,0x687d99,13,0x67caff,0x34476a,'ceramic','arch',1,28,6,0xaecaff,17],
 [5,0x3565a3,4,0x4aaaff,0x32495f,'solar','wing',.18,26,9,0xffeedd,0],
 [1,0x324458,4,0xa0f5ff,0x737a82,'rib','halo',0,21,6,0xcbe3ff,0],
 [1,0x639abb,7,0x36efff,0x8bd9ee,'ice','shard',0,25,5,0xb6faff,19],
 [5,0x111139,5,0xff327b,0x22243f,'solar','tube',0,31,6,0x879fff,30],
 [8,0x195352,6,0x51ffba,0x214a4d,'grid','halo',0,20,8,0x70ffde,0],
 [1,0x582c6b,6,0xd87aff,0x593859,'ceramic','pillar',0,26,4,0xff9ccb,115],
 [2,0x9d7252,5,0xff8822,0x53525c,'rib','arch',0,27,7,0xffce8e,0],
 [7,0x9c5665,5,0xffabcd,0x623f50,'solar','halo',0,23,6,0xffb4a3,0],
 [2,0x7798b8,6,0x66cfff,0x798da4,'ice','shard',0,30,7,0xaddcff,172],
 [7,0xb57546,7,0xff6222,0x453836,'grid','wing',0,34,8,0xff9955,24],
 [2,0xb38745,6,0xffd351,0xa17331,'ceramic','halo',0,32,5,0xffd478,5],
 [3,0xeadac8,10,0x95ffee,0x858271,'rib','arch',1,23,6,0xffefd4,15],
 [9,0xb0cde1,6,0x75dfff,0x2d4f68,'solar','wing',.68,35,8,0xe0efff,-22],
 [3,0xb74927,8,0xffae2c,0x8c3726,'grid','halo',.83,33,6,0xff7a40,-12],
 [6,0x554876,10,0xb099ff,0x3d385a,'ice','tube',1,30,8,0x9b91ff,0],
 [10,0xe59548,7,0xffdd88,0x653930,'ceramic','pillar',.86,36,8,0xffb052,0]
].map(([sky,fog,density,neon,deck,surface,arch,cloud,bend,rise,sun,hue],id)=>({
 sky,fog,density:density*.001,neon,deck,surface,arch,cloud,bend,rise,sun,hue,id,
 x:d=>bend*.55*Math.sin(d/(126+id%4*9)+id)+2*Math.sin(d/65),
 y:d=>rise*.74*Math.cos(d/(84+id%3*10)+id)+1.35*Math.sin(d/57)
}))

