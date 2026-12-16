# Design Protection

The visual layout lives in `layout.css`. 

Do not rewrite page files when adding features. Add script logic only.

To restore design if it breaks:
```
git checkout 0bc95fd -- index.html admin.html producer.html location-admin.html
```
