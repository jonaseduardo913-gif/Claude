# textured voxel-space flyover: real USGS orthoimagery draped on real elevation
import numpy as np, sys, os
from PIL import Image, ImageFilter
from scipy.ndimage import gaussian_filter, zoom
img_p, dem_p, out, mode, nf = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5])
os.makedirs(out, exist_ok=True)
T = np.asarray(Image.open(img_p).convert('RGB').filter(ImageFilter.GaussianBlur(1.0))).astype(np.float32)
R, C = T.shape[:2]
hdr = {}; f = open(dem_p)
for _ in range(6): k, v = f.readline().split(); hdr[k] = float(v)
Z = np.loadtxt(f, dtype=np.float32)            # row0 = north
Z = zoom(Z, (R / Z.shape[0], C / Z.shape[1]), order=3)[:R, :C]
Z = gaussian_filter(Z, 6)
LON0, LON1, LAT0, LAT1 = float(os.environ['BB'].split(',')[0]), float(os.environ['BB'].split(',')[1]), float(os.environ['BB'].split(',')[2]), float(os.environ['BB'].split(',')[3])
mpp = (LON1 - LON0) * 87000 / C                           # metres per pixel
H = (Z - Z.min()) / mpp * 1.0
# --- grading: autumn gold on deciduous (lighter green) vegetation, keep conifers dark green
r, g, b = T[..., 0], T[..., 1], T[..., 2]; lum = 0.3 * r + 0.59 * g + 0.11 * b
veg = np.clip((g - (r + b) / 2) / 12, 0, 1)
asp = veg * np.clip((lum - 60) / 25, 0, 1) * 0.85
gold = np.stack([lum * 2.1 + 40, lum * 1.6 + 20, lum * 0.5], -1)
season = float(os.environ.get('GOLD', '1'))
T = T * (1 - asp[..., None] * season) + gold * asp[..., None] * season
T = (T - 128) * 1.25 + 128; T *= 1.08
# Pando highlight (soft warm glow), centre ~38.5247N 111.7494W
py, px = int((LAT1 - 38.5247) / (LAT1 - LAT0) * R), int((-111.7494 - LON0) / (LON1 - LON0) * C)
yy, xx = np.mgrid[0:R, 0:C]
SC = 4.25 / mpp
glow = np.exp(-(((xx - px) / (95.0 * SC)) ** 2 + ((yy - py) / (80.0 * SC)) ** 2) ** 1.5) * float(os.environ.get('GLOW', '0'))
T = T + glow[..., None] * np.array([90, 60, 0])
# hillshade
gy, gx = np.gradient(H); sh = np.clip(1 - 0.9 * gx + 0.6 * gy, 0.45, 1.4)
T = np.clip(T * sh[..., None], 0, 255)
W_, H_ = 540, 960
def sky(warm):
    t = np.linspace(0, 1, H_)[:, None]
    top = np.array([70, 120, 200]) * (1 - warm) + np.array([70, 60, 110]) * warm
    hor = np.array([200, 225, 245]) * (1 - warm) + np.array([255, 170, 90]) * warm
    return np.repeat((top * (1 - t) + hor * t)[:, None, :], W_, 1)
def render(cx, cy, ang, alt, hor, warm, fov=0.9):
    img = sky(warm).copy(); ybuf = np.full(W_, H_, float)
    xs = np.linspace(-fov, fov, W_); ca, sa = np.cos(ang), np.sin(ang)
    haze = np.array([200, 215, 235]) * (1 - warm) + np.array([255, 175, 110]) * warm
    for d in np.concatenate([np.arange(2, 300, 1.0), np.arange(300, 1500, 3.0), np.arange(1500, 4000, 8.0)]):
        wx = cx + ca * d - sa * xs * d; wy = cy + sa * d + ca * xs * d
        ok = (wx >= 0) & (wx < C) & (wy >= 0) & (wy < R)
        ix = np.clip(wx.astype(int), 0, C - 1); iy = np.clip(wy.astype(int), 0, R - 1)
        h = np.where(ok, H[iy, ix], H.min())
        sy = np.clip(((alt - h) / d * (W_ / (2 * fov)) + H_ * hor), 0, H_).astype(int)
        fg = 1 - np.exp(-d / 1800.0)
        c = np.where(ok[:, None], T[iy, ix] * (1 - fg) + haze * fg, haze)
        for i in np.nonzero(sy < ybuf)[0]:
            img[sy[i]:int(ybuf[i]), i] = c[i]; ybuf[i] = sy[i]
    return img
for k in range(nf):
    u = k / max(nf - 1, 1); e = 0.5 - 0.5 * np.cos(np.pi * u)
    if mode == 'approach':   # from south-west, gliding toward Pando
        cx, cy = px - (900 - 520 * e) * SC, py + (700 - 400 * e) * SC; ang = np.arctan2(py - cy, px - cx); alt = H[py, px] + (420 - 90 * e) * SC; warm = 0.1
        im = render(cx, cy, ang, alt, 0.22, warm)
    elif mode == 'orbit':    # high wide orbit around Pando
        a = np.pi * (0.95 + 0.35 * e); rad = 1100 * SC
        cx, cy = px - rad * np.cos(a) * -1, py + rad * np.sin(a) * -1
        cx, cy = px + rad * np.cos(a), py + rad * np.sin(a); ang = np.arctan2(py - cy, px - cx); alt = H[py, px] + 760 * SC; warm = 0.15
        im = render(cx, cy, ang, alt, 0.12, warm)
    elif mode == 'sunset':   # rising and pulling back at golden hour
        cx, cy = px - (500 + 300 * e) * SC, py + (400 + 250 * e) * SC; ang = np.arctan2(py - cy, px - cx); alt = H[py, px] + (380 + 700 * e) * SC; warm = 0.85
        im = render(cx, cy, ang, alt, 0.26 - 0.1 * e, warm)
    o = Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).resize((1080, 1920), Image.BICUBIC)
    o = o.filter(ImageFilter.GaussianBlur(1.2)).filter(ImageFilter.UnsharpMask(3, 40, 3))
    o.save(f'{out}/{k:04d}.jpg', quality=90); print(k, end=' ', flush=True)
