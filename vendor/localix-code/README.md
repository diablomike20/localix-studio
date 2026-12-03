# Localix Code's chat packages

Studio's chat is Localix Code's: the same view model, sans-I/O core, runtime and React ui, over
localixd's SDK. `packages/` is a copy of `localix-code/packages/{contracts,patch,view,core,runtime,ui}`
at the commit in `SOURCE`, refreshed by `scripts/sync-localix-code.sh`; never edit it here. A
change goes to localix-code first, then is synced.
