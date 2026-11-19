"""座標與距離工具。"""

from __future__ import annotations

import math

EARTH_RADIUS_M = 6_371_008.8

TW_LAT_MIN, TW_LAT_MAX = 21.8, 26.5
TW_LON_MIN, TW_LON_MAX = 118.1, 122.2


def in_taiwan(lat: float | None, lon: float | None) -> bool:
    if lat is None or lon is None:
        return False
    return TW_LAT_MIN <= lat <= TW_LAT_MAX and TW_LON_MIN <= lon <= TW_LON_MAX


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """球面直線距離（公尺）。這不是開車距離。"""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(min(1.0, math.sqrt(a)))


def bounding_box(lat: float, lon: float, radius_m: float) -> tuple[float, float, float, float]:
    """回傳 (lat_min, lat_max, lon_min, lon_max)，供 SQL 先以 bbox 粗篩。"""
    dlat = math.degrees(radius_m / EARTH_RADIUS_M)
    cos_lat = max(0.01, math.cos(math.radians(lat)))
    dlon = math.degrees(radius_m / (EARTH_RADIUS_M * cos_lat))
    return lat - dlat, lat + dlat, lon - dlon, lon + dlon


def route_box(
    a_lat: float, a_lon: float, b_lat: float, b_lon: float, radius_m: float
) -> tuple[float, float, float, float]:
    """涵蓋起點、終點各自 radius 的 bbox，供 SQL 先粗篩沿線地點。"""
    a = bounding_box(a_lat, a_lon, radius_m)
    b = bounding_box(b_lat, b_lon, radius_m)
    return min(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), max(a[3], b[3])


def route_position(
    lat: float, lon: float, a_lat: float, a_lon: float, b_lat: float, b_lon: float
) -> tuple[float, float]:
    """地點在起點—終點直線線段上的位置：回傳 (到線段的最短直線距離公尺, 沿線比例 0～1)。

    以線段中點緯度縮放經度找出線段上最近的點，再算球面距離；台灣範圍內誤差可忽略。起終點相同時距離就是到起點、比例為 0。
    這不是開車距離。
    """
    k = math.cos(math.radians((a_lat + b_lat) / 2))
    dx, dy = (b_lon - a_lon) * k, b_lat - a_lat
    px, py = (lon - a_lon) * k, lat - a_lat
    length = dx * dx + dy * dy
    t = 0.0 if length == 0 else max(0.0, min(1.0, (px * dx + py * dy) / length))
    return haversine_m(lat, lon, a_lat + t * (b_lat - a_lat), a_lon + t * (b_lon - a_lon)), t


def distance_to_segment_m(lat: float, lon: float, a_lat: float, a_lon: float, b_lat: float, b_lon: float) -> float:
    """地點到起點—終點直線線段的最短直線距離（公尺）；起終點相同時就是到起點的距離。這不是開車距離。"""
    return route_position(lat, lon, a_lat, a_lon, b_lat, b_lon)[0]
