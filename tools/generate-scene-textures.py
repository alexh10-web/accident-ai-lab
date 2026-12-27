"""Original, seamless 2048px luminance maps for the Accident AI diorama."""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from pathlib import Path
N=2048
rng=np.random.default_rng(12871)
def noise(sigma):
    n=rng.normal(size=(N,N)).astype(np.float32)
    if np.any(np.asarray(sigma)>0):n=gaussian_filter(n,sigma,mode='wrap')
    return n/(n.std()+1e-8)
def img(name,n):
    arr=np.uint8(np.clip(n,0,1)*255)
    Image.fromarray(arr,'L').save(Path(__file__).resolve().parents[1] / 'docs' / 'textures'/(name+'.webp'),format='WEBP',quality=68,method=4)
# Asphalt: aggregates ranging from fine grit to coarse patches, plus tiny dark pores.
a=noise(1.05);b=noise(3.2);c=noise(14);d=noise(68);e=noise(170)
asphalt=.57+.045*a+.040*b+.055*c+.075*d+.018*e-.045*np.maximum(0,-a-1.0)**2
img('asphalt-2k',asphalt)
# Grass: fine irregular leaf clumps and interleaving darker soil/verdant patches.
a=noise((.6,2.4));b=noise((3.5,1.2));c=noise(8);d=noise(39);e=noise(135)
grass=.59+.055*a+.055*b+.065*c+.095*d+.045*e
img('grass-2k',grass)
# Cast concrete: subtle stone mottling and pinholes; no baked direction-dependent lighting.
a=noise(.8);b=noise(6);c=noise(27);d=noise(100)
concrete=.64+.018*a+.026*b+.044*c+.035*d-.04*np.maximum(0,-a-1.8)**2
img('concrete-2k',concrete)
# Staggered masonry with periodic joints and per-block diffuse variation.
u,v=np.meshgrid(np.arange(N,dtype=np.float32)/N,np.arange(N,dtype=np.float32)/N)
rows=24;cols=12
row=np.floor(v*rows).astype(int);xx=u*cols+(row%2)*.5
col=np.floor(xx).astype(int)%cols
fy=(v*rows)%1;fx=xx%1
dist=np.minimum(np.minimum(fx,1-fx)*2,np.minimum(fy,1-fy))
joints=np.clip(dist/.045,0,1)
block=rng.uniform(-.11,.11,size=(rows,cols))
facade=(.61+block[row,col]+noise(4)*.025+noise(24)*.027)*(.68+.32*joints)
img('facade-2k',facade)
