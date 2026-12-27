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
    out=Path(__file__).resolve().parents[1] / 'docs' / 'textures'
    out.mkdir(parents=True,exist_ok=True)
    image=Image.fromarray(arr,'L')
    image.save(out/(name+'.webp'),format='WEBP',quality=65,method=4)
    image.resize((1024,1024),Image.Resampling.LANCZOS).save(out/(name.replace('2k','1k')+'.webp'),format='WEBP',quality=64,method=4)
# Asphalt: aggregates ranging from fine grit to coarse patches, plus tiny dark pores.
a=noise(.8);b=noise(2.4);c=noise(6);d=noise(25);e=noise(115)
asphalt=.56+.065*a+.035*b+.018*c+.009*d+.004*e-.025*np.maximum(0,-a-1.25)**2
img('asphalt-2k',asphalt)
# Grass: fine irregular leaf clumps and interleaving darker soil/verdant patches.
a=noise((.8,3.8));b=noise((3.8,.8));c=noise(5);d=noise(18);e=noise(90)
# fine interwoven blades; no large mottled patches or repeating blocks
grass=.59+.072*a+.066*b+.031*c+.025*d+.012*e-.025*np.maximum(0,-b-1.2)**2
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

