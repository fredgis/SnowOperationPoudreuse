"""Lift reference data for the fictional ski resort "Val Poudreuse".

Shared by the Snowflake generator (review texts) and the Fabric notebook (lifts table).
"""

LIFTS = [
    {"id": 1, "name": "Glacier Gondola", "type": "Gondola", "sector": "Glacier", "base_altitude": 1850, "top_altitude": 3050, "capacity": 2800, "crowd": "high"},
    {"id": 2, "name": "Dome Funitel", "type": "Funitel", "sector": "Glacier", "base_altitude": 2100, "top_altitude": 3200, "capacity": 3200, "crowd": "medium"},
    {"id": 3, "name": "Marmots Chairlift", "type": "Chairlift", "sector": "Village", "base_altitude": 1600, "top_altitude": 2150, "capacity": 2400, "crowd": "high"},
    {"id": 4, "name": "Ridge Chairlift", "type": "Chairlift", "sector": "Ridge", "base_altitude": 2200, "top_altitude": 2750, "capacity": 2200, "crowd": "medium"},
    {"id": 5, "name": "Col Chairlift", "type": "Chairlift", "sector": "Col", "base_altitude": 1900, "top_altitude": 2600, "capacity": 2000, "crowd": "medium"},
    {"id": 6, "name": "Panorama Gondola", "type": "Gondola", "sector": "Village", "base_altitude": 1550, "top_altitude": 2300, "capacity": 2600, "crowd": "high"},
    {"id": 7, "name": "Lake T-bar", "type": "T-bar", "sector": "Lake", "base_altitude": 1700, "top_altitude": 1950, "capacity": 900, "crowd": "low"},
    {"id": 8, "name": "Squirrels T-bar", "type": "T-bar", "sector": "Village", "base_altitude": 1550, "top_altitude": 1700, "capacity": 800, "crowd": "low"},
    {"id": 9, "name": "Grand Bec Chairlift", "type": "Chairlift", "sector": "Ridge", "base_altitude": 2000, "top_altitude": 2850, "capacity": 2400, "crowd": "medium"},
    {"id": 10, "name": "Baby T-bar", "type": "T-bar", "sector": "Village", "base_altitude": 1550, "top_altitude": 1600, "capacity": 600, "crowd": "low"},
]
