# base colours (sRGB 0-255), used for bounce light in the bake and as tints on the site
PAL = dict(brick=(150,54,46),redp=(158,56,48),redt=(150,40,34),white=(226,222,210),whited=(214,206,190),whitec=(232,230,224),cream=(196,184,152),conc=(150,144,132),concd=(112,106,96),concf=(150,146,136),
 greyp=(176,176,172),yellowp=(196,180,128),yellow=(196,140,58),tile=(216,212,200),board=(216,212,200),steel=(206,206,202),steelg=(120,122,122),sheet=(168,170,172),sign=(84,84,150),brass=(150,120,60),
 dark=(28,28,28),black=(24,24,26),green=(26,62,44),teal=(62,112,112),maroon=(96,22,26),soil=(70,52,38),grille=(90,90,90),cityA=(170,172,178),cityB=(186,180,168),cityC=(178,166,150),roof=(140,138,132))
lin = lambda c: tuple(((v/255+.055)/1.055)**2.4 if v/255 > .04045 else v/255/12.92 for v in c)
