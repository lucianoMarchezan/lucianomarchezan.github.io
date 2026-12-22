---
layout: archive
title: "Teaching"
permalink: /teaching/
author_profile: true
---

{% include base_path %}

## University of York

<div class="list__item">
  <article class="archive__item">
    <h3 class="archive__item-title" style="margin-top:0">
      <a href="https://www.york.ac.uk/students/studying/manage/programmes/module-catalogue/module/COM00071H/2026-27" target="_blank" rel="noopener noreferrer">COM00071H Engineering LLM-Based Agents &amp; Applications</a>
    </h3>
    <p>Module (20 credits), <i>Department of Computer Science</i>, Semester 2, 2026-27</p>
  </article>
</div>

## Johannes Kepler University Linz (JKU), 2020-2025

{% for post in site.teaching reversed %}
<div class="list__item">
  <article class="archive__item">
    <h3 class="archive__item-title" style="margin-top:0">{{ post.title }}</h3>
    <p>{{ post.type }}, <i>{{ post.venue }}</i>, {{ post.date | date: "%Y" }}</p>
  </article>
</div>
{% endfor %}
