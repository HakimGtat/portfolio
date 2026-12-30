# Softens the shadow's edges and saves each rendered PNG as WebP: python finish.py out public/clay
import sys
from pathlib import Path
import numpy as np
from PIL import Image

src, dst = Path(sys.argv[1]), Path(sys.argv[2])
for f in src.glob('*.png'):
    if f.stem.startswith('robot-'):  # parts laid over the robot have no shadow to soften
        Image.open(f).save(dst / f'{f.stem}.webp', quality=88, method=6); continue
    im=np.asarray(Image.open(f)).astype(float); h,w=im.shape[:2]
    e=.13*w if f.stem=='robot' else .09*w if w==h else .03*w
    x=np.minimum(np.arange(w),w-1-np.arange(w)); y=h-1-np.arange(h)
    r=np.clip(x/e,0,1)[None,:]*np.clip(y/(.09*h),0,1)[:,None]; r=r*r*(3-2*r)
    im[...,3]=np.clip((im[...,3]-40)/215,0,1)*255*r
    Image.fromarray(im.astype('uint8')).save(dst / f"{f.stem.replace('coils-1-', 'strip-')}.webp",quality=86,method=6)
