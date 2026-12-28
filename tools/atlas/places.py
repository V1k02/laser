"""Where the map has closer pictures. lon/lat: the sailing area. near/wide: width of the close-up and of the surroundings in km.
deep: greatest depth of the lake in metres (the bed is drawn from the distance to the shore; the sea has real soundings)."""
WORLD = dict(w=-140, e=165, s=-52, n=71)
EUROPE = dict(w=-15, e=33, s=34.2, n=60.5)
PLACES = {
    "senec":    dict(lon=17.4240, lat=48.2178, near=6,  wide=110, deep=12),
    "slnava":   dict(lon=17.8385, lat=48.5640, near=9,  wide=110, deep=6),
    "mara":     dict(lon=19.5150, lat=49.1020, near=17, wide=120, deep=43),
    "torun":    dict(lon=18.5250, lat=53.0110, near=9, wide=130, deep=5),
    "balaton":  dict(lon=17.9000, lat=46.9300, near=22, wide=130, deep=11),
    "attersee": dict(lon=13.5400, lat=47.8700, near=24, wide=130, deep=169),
    "garda":    dict(lon=10.8600, lat=45.8500, near=24, wide=140, deep=346),
    "portoroz": dict(lon=13.5550, lat=45.5080, near=20, wide=150),
    "kiel":     dict(lon=10.2100, lat=54.4300, near=26, wide=170),
    "nida":     dict(lon=21.0300, lat=55.3000, near=28, wide=170, deep=6),
    "hyeres":   dict(lon=6.1800,  lat=43.0550, near=30, wide=170),
    "palma":    dict(lon=2.6600,  lat=39.5150, near=30, wide=200),
    "miami":    dict(lon=-80.2050, lat=25.7000, near=30, wide=200, far=1900),
    "enoshima": dict(lon=139.4900, lat=35.2850, near=26, wide=200, far=1900),
    "sydney":   dict(lon=151.2550, lat=-33.8500, near=22, wide=170, far=1900),
}
