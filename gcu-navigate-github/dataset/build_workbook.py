import os
import pandas as pd

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ORIGINAL_XLSX = os.path.join(BASE_DIR, "original_campus_locations.xlsx")
OUT_XLSX = os.path.join(BASE_DIR, "campus_locations.xlsx")
OUT_LOC_CSV = os.path.join(BASE_DIR, "campus_locations.csv")
OUT_PATHS_CSV = os.path.join(BASE_DIR, "campus_paths.csv")

df_loc = pd.read_excel(
    ORIGINAL_XLSX,
    sheet_name="Campus_Locations",
    dtype={"Signboard_No": "Int64", "Room_Number": str},
)
df_loc.to_csv(OUT_LOC_CSV, index=False)

loc_map = {row["Location_ID"]: row["Location_Name"] for _, row in df_loc.iterrows()}

# Candidate pedestrian connections across all 46 GPS-pinned GCU locations (GCU001-GCU046).
# Distance_m and Estimated_Walking_Time_min remain blank (None) with Survey_Status="Pending"
# because straight-line GPS distance is NOT treated as an actual surveyed walking distance.
candidate_pairs = [
    # Entrance & East Academic Corridor
    ("GCU023", "GCU024", "Walkway", True, True, "Front Office to Incubation Centre — candidate link awaiting field survey"),
    ("GCU024", "GCU020", "Walkway", True, True, "Incubation Centre to Fashion Design Laboratory — candidate link awaiting field survey"),
    ("GCU023", "GCU025", "Walkway", True, True, "Front Office to Central Research Laboratory — candidate link awaiting field survey"),
    ("GCU023", "GCU015", "Walkway", True, True, "Front Office to Office of the Controller of Examination — candidate link awaiting field survey"),
    ("GCU015", "GCU014", "Corridor", True, True, "Controller of Examination to Chemistry Laboratory — candidate link awaiting field survey"),
    ("GCU015", "GCU019", "Corridor", True, True, "Controller of Examination to BHM Boys Washroom (4th fl) — candidate link awaiting field survey"),
    ("GCU025", "GCU028", "Corridor", True, True, "Central Research Laboratory to Biotechnology Laboratory — candidate link awaiting field survey"),
    ("GCU028", "GCU029", "Corridor", True, True, "Biotechnology Laboratory to Girls & Boys Washroom — candidate link awaiting field survey"),
    ("GCU028", "GCU031", "Corridor", True, True, "Biotechnology Laboratory to Genetics Laboratory (UG) — candidate link awaiting field survey"),
    ("GCU031", "GCU034", "Corridor", True, True, "Genetics Laboratory to Infirmary / Girls Washroom — candidate link awaiting field survey"),
    ("GCU034", "GCU035", "Corridor", True, True, "Shared PG Block pin: Infirmary / Girls Washroom to NCC & NSS Office"),
    ("GCU035", "GCU036", "Corridor", True, True, "Shared PG Block pin: NCC & NSS Office to NCC Unit Office"),
    ("GCU035", "GCU037", "Corridor", True, True, "Shared PG Block pin: NCC & NSS Office to NSS Unit Office"),
    ("GCU023", "GCU011", "Walkway", True, True, "Front Office to ATM & Federal Bank Branch — candidate link awaiting field survey"),
    ("GCU011", "GCU012", "Walkway", True, True, "Shared pin: ATM & Federal Bank Branch to Garden Glam"),
    ("GCU011", "GCU009", "Walkway", True, True, "ATM & Federal Bank Branch to Department of Life Science — candidate link awaiting field survey"),
    ("GCU009", "GCU007", "Walkway", True, True, "Department of Life Science to Gents Washroom - Campus — candidate link awaiting field survey"),
    ("GCU007", "GCU022", "Walkway", True, True, "Gents Washroom to Library — candidate link awaiting field survey"),

    # Central Academic Hub & Crystal Block
    ("GCU023", "GCU022", "Walkway", True, True, "Front Office to Library — candidate link awaiting field survey"),
    ("GCU022", "GCU010", "Walkway", True, True, "Library to IT Department — candidate link awaiting field survey"),
    ("GCU022", "GCU021", "Walkway", True, True, "Library to Girls Washroom - Campus — candidate link awaiting field survey"),
    ("GCU022", "GCU032", "Walkway", True, True, "Library to GCU Incubation Centre Testing Laboratory — candidate link awaiting field survey"),
    ("GCU021", "GCU008", "Walkway", True, True, "Girls Washroom - Campus to Crystal Block — candidate link awaiting field survey"),
    ("GCU010", "GCU008", "Walkway", True, True, "IT Department to Crystal Block — candidate link awaiting field survey"),
    ("GCU008", "GCU006", "Corridor", True, True, "Crystal Block to Career Guide & Placement Office - Engineering — candidate link awaiting field survey"),
    ("GCU008", "GCU004", "Corridor", True, True, "Crystal Block to Computer Science Department — candidate link awaiting field survey"),
    ("GCU004", "GCU005", "Corridor", True, True, "Shared pin: Computer Science Department to Girls Washroom - CS Area"),
    ("GCU006", "GCU003", "Walkway", True, True, "Placement Office to Coursera Laboratory — candidate link awaiting field survey"),
    ("GCU003", "GCU002", "Walkway", True, True, "Coursera Laboratory to Open Air Auditorium — candidate link awaiting field survey"),
    ("GCU002", "GCU001", "Walkway", True, True, "Open Air Auditorium to Auditorium — candidate link awaiting field survey"),
    ("GCU008", "GCU001", "Walkway", True, True, "Crystal Block to Auditorium — candidate link awaiting field survey"),

    # West Block, Sports & Hostel Zone
    ("GCU008", "GCU013", "Walkway", True, True, "Crystal Block to Department of Physical Education — candidate link awaiting field survey"),
    ("GCU013", "GCU018", "Walkway", True, True, "Department of Physical Education to Futsal Ground — candidate link awaiting field survey"),
    ("GCU018", "GCU016", "Walkway", True, True, "Futsal Ground to West Block - Girls & Boys Washroom — candidate link awaiting field survey"),
    ("GCU016", "GCU017", "Corridor", True, True, "West Block Washroom to West Block — candidate link awaiting field survey"),
    ("GCU017", "GCU026", "Stairs", True, False, "West Block to West Block - 2nd Floor (stairs) — candidate link awaiting field survey"),
    ("GCU017", "GCU027", "Walkway", True, True, "West Block to Basketball Court — candidate link awaiting field survey"),
    ("GCU026", "GCU030", "Corridor", True, True, "West Block 2nd Floor to Exercise Laboratory — candidate link awaiting field survey"),
    ("GCU027", "GCU033", "Walkway", True, True, "Basketball Court to Commerce Department (West Block) — candidate link awaiting field survey"),
    ("GCU033", "GCU041", "Walkway", True, True, "Commerce Department to Campus Hostel - A — candidate link awaiting field survey"),
    ("GCU018", "GCU044", "Walkway", True, True, "Futsal Ground to Food Court — candidate link awaiting field survey"),
    ("GCU041", "GCU044", "Walkway", True, True, "Campus Hostel - A to Food Court — candidate link awaiting field survey"),
    ("GCU044", "GCU045", "Walkway", True, True, "Shared pin: Food Court to Yellow House"),

    # North Campus: PG Block, BHM Block & Green House
    ("GCU044", "GCU046", "Walkway", True, True, "Food Court to PG Block — candidate link awaiting field survey"),
    ("GCU046", "GCU042", "Walkway", True, True, "PG Block to BHM Block — candidate link awaiting field survey"),
    ("GCU022", "GCU042", "Walkway", True, True, "Library to BHM Block — candidate link awaiting field survey"),
    ("GCU032", "GCU039", "Walkway", True, True, "Incubation Centre Testing Lab to Green House — candidate link awaiting field survey"),
    ("GCU039", "GCU042", "Walkway", True, True, "Green House to BHM Block — candidate link awaiting field survey"),
    ("GCU042", "GCU043", "Corridor", True, True, "BHM Block to BHM - Girls Washroom (1st floor) — candidate link awaiting field survey"),
    ("GCU042", "GCU038", "Corridor", True, True, "BHM Block to BHM - Boys Washroom (2nd floor) — candidate link awaiting field survey"),
    ("GCU038", "GCU040", "Corridor", True, True, "BHM Boys Washroom (2nd fl) to BHM - Girls Washroom (3rd fl) — candidate link awaiting field survey"),
    ("GCU031", "GCU042", "Walkway", True, True, "Genetics Lab (PG Block) to BHM Block — candidate link awaiting field survey"),
]

path_rows = []
for idx, (u, v, ptype, bidir, access, note) in enumerate(candidate_pairs, start=1):
    path_rows.append({
        "Path_ID": f"PATH{idx:03d}",
        "From_Location_ID": u,
        "From_Location_Name": loc_map.get(u, ""),
        "To_Location_ID": v,
        "To_Location_Name": loc_map.get(v, ""),
        "Distance_m": None,
        "Path_Type": ptype,
        "Bidirectional": bidir,
        "Accessible": access,
        "Estimated_Walking_Time_min": None,
        "Survey_Status": "Pending",
        "Notes": note,
    })

df_paths = pd.DataFrame(path_rows)
df_paths.to_csv(OUT_PATHS_CSV, index=False)

with pd.ExcelWriter(OUT_XLSX, engine="openpyxl") as writer:
    df_loc.to_excel(writer, sheet_name="Campus_Locations", index=False)
    df_paths.to_excel(writer, sheet_name="Campus_Paths", index=False)

print(f"Generated {OUT_XLSX} with Campus_Locations ({len(df_loc)} rows) and Campus_Paths ({len(df_paths)} rows).")
