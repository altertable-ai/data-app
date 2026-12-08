# Earn the abstraction

Every layer costs the reader a jump, and every public export costs every app author. Add one only for a concrete requirement or a second real consumer.

- Start inline and in the owning module. Extract when two sites share one concept with the same reason to change. Similar syntax is not a shared concept.
- Keep the public API focused on concrete app needs. Do not add options, generics, or extension points for imagined future apps.
- Reject a shared API that needs mode flags to reconcile different meanings. Two clear functions beat one configurable one.
- Do not wrap a function to rename it, forward its arguments, or hide one line.
- Delete the old path in the same change once its last caller moves. A breaking public change ships with its migration instead of a compatibility layer.
- When you do add a layer or an export, name the requirement that justified it in the PR description.
