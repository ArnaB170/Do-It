"""Generates the Do-It app icons (gold tile with a check mark) into apps/mobile/assets.

Run: python3 apps/mobile/scripts/make-icons.py   (needs: pip install cairocffi)
"""
import math
import os
import cairocffi as cairo

OUT = os.path.join(os.path.dirname(__file__), "..", "assets")
BG = (0x0E / 255, 0x0F / 255, 0x11 / 255)
GOLD_TOP = (0xE6 / 255, 0xC4 / 255, 0x86 / 255)
GOLD_BOT = (0xC2 / 255, 0x92 / 255, 0x4A / 255)
INK = (0x1A / 255, 0x14 / 255, 0x08 / 255)


def rounded(ctx, x, y, w, h, r):
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()


def tile(ctx, cx, cy, size, mono=False):
    """Gold rounded tile with a dark check, centred at (cx, cy)."""
    x, y = cx - size / 2, cy - size / 2
    rounded(ctx, x, y, size, size, size * 0.28)
    if mono:
        ctx.set_source_rgba(1, 1, 1, 1)
        ctx.fill()
    else:
        g = cairo.LinearGradient(0, y, 0, y + size)
        g.add_color_stop_rgb(0, *GOLD_TOP)
        g.add_color_stop_rgb(1, *GOLD_BOT)
        ctx.set_source(g)
        ctx.fill_preserve()
        # soft top highlight
        h = cairo.LinearGradient(0, y, 0, y + size * 0.5)
        h.add_color_stop_rgba(0, 1, 1, 1, 0.22)
        h.add_color_stop_rgba(1, 1, 1, 1, 0)
        ctx.set_source(h)
        ctx.fill()
    # check mark
    ctx.set_line_width(size * 0.105)
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    ctx.move_to(x + size * 0.27, y + size * 0.53)
    ctx.line_to(x + size * 0.44, y + size * 0.69)
    ctx.line_to(x + size * 0.74, y + size * 0.35)
    if mono:
        ctx.set_operator(cairo.OPERATOR_CLEAR)
        ctx.stroke()
        ctx.set_operator(cairo.OPERATOR_OVER)
    else:
        ctx.set_source_rgb(*INK)
        ctx.stroke()


def surface(size):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size)
    return s, cairo.Context(s)


def save(s, name):
    s.write_to_png(os.path.join(OUT, name))


# App icon (iOS / fallback): dark square, tile fills ~62%.
s, c = surface(1024)
c.set_source_rgb(*BG); c.paint()
tile(c, 512, 512, 640)
save(s, "icon.png")

# Android adaptive icon: 108dp canvas, keep content inside the 66dp safe zone (~61%).
s, c = surface(512)
tile(c, 256, 256, 250)
save(s, "android-icon-foreground.png")

s, c = surface(512)
c.set_source_rgb(*BG); c.paint()
save(s, "android-icon-background.png")

s, c = surface(432)
tile(c, 216, 216, 210, mono=True)
save(s, "android-icon-monochrome.png")

# Splash: tile on transparent (app.json sets the dark background).
s, c = surface(1024)
tile(c, 512, 512, 520)
save(s, "splash-icon.png")

s, c = surface(48)
c.set_source_rgb(*BG); c.paint()
tile(c, 24, 24, 34)
save(s, "favicon.png")
print("icons written to", os.path.abspath(OUT))
