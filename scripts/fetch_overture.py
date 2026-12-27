import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq, sys, time
s3=fs.S3FileSystem(anonymous=True,region='us-west-2')
rel='overturemaps-us-west-2/release/2026-12-16.0/'
X0,X1,Y0,Y1=-74.075,-73.885,40.655,40.86
def get(path,cols,out):
    t=time.time()
    d=ds.dataset(rel+path,filesystem=s3,format='parquet')
    f=(ds.field('bbox','xmin')<X1)&(ds.field('bbox','xmax')>X0)&(ds.field('bbox','ymin')<Y1)&(ds.field('bbox','ymax')>Y0)
    tb=d.to_table(columns=cols,filter=f)
    pq.write_table(tb,out); print(path,tb.num_rows,round(time.time()-t),'s',flush=True)
which=sys.argv[1]
if which=='b': get('theme=buildings/type=building',['id','geometry','height','num_floors','min_height','class','subtype','names','bbox'],'/tmp/nyc/buildings.parquet')
if which=='p': get('theme=buildings/type=building_part',['id','geometry','height','min_height','num_floors','building_id','bbox'],'/tmp/nyc/parts.parquet')
if which=='s': get('theme=transportation/type=segment',['id','geometry','subtype','class','names','bbox'],'/tmp/nyc/segments.parquet')
if which=='w': get('theme=base/type=water',['id','geometry','subtype','class','bbox'],'/tmp/nyc/water.parquet')
if which=='lu': get('theme=base/type=land_use',['id','geometry','subtype','class','bbox'],'/tmp/nyc/landuse.parquet')
if which=='l': get('theme=base/type=land',['id','geometry','subtype','class','bbox'],'/tmp/nyc/land.parquet')
