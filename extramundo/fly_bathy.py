# voxel-space flyover of real GMRT bathymetry -> jpg frames
import numpy as np, sys, os
from PIL import Image
from scipy.ndimage import gaussian_filter
asc, out, mode = sys.argv[1], sys.argv[2], sys.argv[3]
nf = int(sys.argv[4]); os.makedirs(out, exist_ok=True)
hdr = {}; f = open(asc)
for _ in range(6): k, v = f.readline().split(); hdr[k] = float(v)
Z = np.loadtxt(f, dtype=np.float32)[::-1]       # row0 = south
Z[Z < -20000] = np.nan; Z = np.where(np.isnan(Z), np.nanmean(Z), Z)
cell = hdr['cellsize'] * 111000.0
Zs = gaussian_filter(Z, 0.7)
EX = 2.2
H = Zs / cell * EX                               # height in cell units
gy, gx = np.gradient(Zs * EX, cell)
nx, ny, nz = -gx, -gy, np.ones_like(gx); n = np.sqrt(nx**2 + ny**2 + nz**2)
L = np.array([-0.75, 0.45, 0.45]); L /= np.linalg.norm(L)
shade = np.clip((nx * L[0] + ny * L[1] + nz * L[2]) / n, 0, 1) ** 2.2
d = (Z - Z.min()) / (Z.max() - Z.min())      # 0 deep .. 1 shallow
c0 = np.array([10, 28, 60]); c1 = np.array([30, 110, 140]); c2 = np.array([170, 185, 165])
col = np.where(d[..., None] < 0.6, c0 + (c1 - c0) * (d[..., None] / 0.6), c1 + (c2 - c1) * ((d[..., None] - 0.6) / 0.4))
col = col * (0.12 + 1.6 * shade[..., None])
R, C = Z.shape
# trench path: deepest row per column (smoothed)
rows = gaussian_filter(np.argmin(gaussian_filter(Z, 6), axis=0).astype(float), 40)
W_, H_ = 540, 960                                  # render half-res then upscale
FOG = np.array([2, 7, 18])
def render(px, py, ang, alt, pitch, fov=1.0):
    img = np.zeros((H_, W_, 3)); ybuf = np.full(W_, H_, float)
    xs = np.linspace(-fov, fov, W_)
    ca, sa = np.cos(ang), np.sin(ang)
    for dist in np.concatenate([np.arange(1, 60, 0.25), np.arange(60, 400, 1.0), np.arange(400, 900, 3.0)]):
        wx = px + ca * dist - sa * xs * dist; wy = py + sa * dist + ca * xs * dist
        ix = np.clip(wx.astype(int), 0, C - 1); iy = np.clip(wy.astype(int), 0, R - 1)
        h = H[iy, ix]
        sy = (alt - h) / dist * (W_ * 0.9) + H_ * pitch
        fog = 1 - np.exp(-dist / 420.0)
        c = col[iy, ix] * (1 - fog[..., None] if np.ndim(fog) else 1 - fog) + FOG * fog
        sy = np.clip(sy, 0, H_).astype(int)
        for i in np.nonzero(sy < ybuf)[0]:
            img[sy[i]:int(ybuf[i]), i] = c[i]; ybuf[i] = sy[i]
    for i in range(W_): img[:int(ybuf[i]), i] = FOG    # water above
    # vertical gradient of water (darker up)
    g = np.linspace(0.55, 1.0, H_)[:, None, None]; img = img * g
    return img
rng = np.random.default_rng(1); snow = rng.random((260, 3))
for k in range(nf):
    u = k / max(nf - 1, 1); e = 0.5 - 0.5 * np.cos(np.pi * u)
    if mode == 'trench':      # glide along the fracture valley, low altitude
        cx = 300 + 1500 * e; cy = np.interp(cx + 80, np.arange(C), rows)
        ang = np.arctan2(np.interp(cx + 160, np.arange(C), rows) - cy, 160)
        alt = H[int(cy), int(cx)] + 70 - 15 * e; img = render(cx, cy - 4, ang, alt, 0.26)
    elif mode == 'wide':      # high, wide view revealing the scar, slowly rising
        cx = 200 + 500 * e; cy = np.interp(cx, np.arange(C), rows) - 260
        ang = np.arctan2(np.interp(cx + 600, np.arange(C), rows) - cy, 600)
        alt = H.max() + 90 + 60 * e; img = render(cx, cy, ang, alt, 0.18 - 0.04 * e, 1.1)
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).resize((1080, 1920), Image.BICUBIC)
    a = np.asarray(im).astype(float)
    # marine snow drifting
    for x, y, s in snow:
        yy = int(((y - 0.25 * u * (0.5 + s)) % 1) * 1920); xx = int(x * 1080); r = 1 + int(3 * s)
        a[max(0, yy - r):yy + r, max(0, xx - r):xx + r] = a[max(0, yy - r):yy + r, max(0, xx - r):xx + r] * 0.4 + 160 * 0.6 * s
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f'{out}/{k:04d}.jpg', quality=90)
    print(k, end=' ', flush=True)
