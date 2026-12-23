---
layout: archive
title: "Teaching"
permalink: /teaching/
author_profile: true
---

{% include base_path %}

{% comment %} Content lives in _data/teaching.yml {% endcomment %}
{% for inst in site.data.teaching %}
## {{ inst.institution }}

{% if inst.subtitle %}*{{ inst.subtitle }}*{% endif %}

{% for c in inst.courses %}
{% if c.url %}### [{{ c.title }}]({{ c.url }}){:target="_blank" rel="noopener noreferrer"}{% else %}### {{ c.title }}{% endif %}

{{ c.details }}. **{{ c.start }} - {{ c.end | default: "present" }}**

{% if c.list %}
{{ c.list_label }}

{% for item in c.list -%}
- {{ item }}
{% endfor %}
{% endif %}

{% endfor %}
{% endfor %}
