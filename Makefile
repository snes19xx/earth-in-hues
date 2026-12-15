PY := PYTHONPATH=pipeline $(HOME)/miniforge3/bin/mamba run -n geo_env python -u
DATA := raw
OUT := data

.PHONY: setup colors stats fetch timeseries space epic masks cloudmap worlds lookups hexgrid palette climate all test serve clean

setup:
	$(HOME)/miniforge3/bin/mamba env update -n geo_env -f environment.yml

colors:
	$(PY) -m earthhues colors --data $(DATA) --out $(OUT)

stats:
	$(PY) -m earthhues stats --data $(DATA) --out $(OUT)

fetch:
	$(PY) -m earthhues fetch

timeseries:
	$(PY) -m earthhues timeseries --data $(DATA) --out $(OUT)

space:
	$(PY) -m earthhues space --data $(DATA) --out $(OUT)

epic:
	$(PY) -m earthhues epic --data $(DATA) --out $(OUT)

masks:
	$(PY) -m earthhues masks --data $(DATA) --out $(OUT)

cloudmap:
	$(PY) -m earthhues cloudmap --data $(DATA) --out $(OUT)

worlds:
	$(PY) -m earthhues worlds --data $(DATA) --out $(OUT)

lookups:
	$(PY) -m earthhues lookups

hexgrid:
	$(PY) -m earthhues hexgrid --data $(DATA)

palette:
	$(PY) -m earthhues palette

climate:
	$(PY) -m earthhues climate

all: colors stats masks cloudmap timeseries space epic

test:
	$(PY) -m pytest -q

serve:
	cd site && npx vite --host 0.0.0.0 --port 5173

clean:
	rm -rf pipeline/*.egg-info .pytest_cache
	find . -name __pycache__ -type d -exec rm -rf {} +
