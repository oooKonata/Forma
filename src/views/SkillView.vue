<script setup lang="ts">
import { computed } from 'vue'
import skillSource from '../../.dsh/skills/forma-design-system/SKILL.md?raw'
import { renderMarkdown } from '@/utils/markdown'

const rendered = computed(() => renderMarkdown(skillSource))

const lineCount = computed(() => skillSource.trim().split(/\r?\n/).length)

const jump = (id: string) => {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
</script>

<template>
  <div class="skill-page">
    <header class="skill-head">
      <p class="skill-eyebrow">Skill</p>
      <h1 class="skill-title">forma-design-system</h1>
      <p class="skill-sub">
        The written rules this interface is built from — the feel, the voice, the
        layout habits and the small decisions. Read straight from
        <code>.dsh/skills/forma-design-system/SKILL.md</code> · {{ lineCount }} lines.
      </p>
    </header>

    <div class="skill-grid">
      <nav class="skill-toc" aria-label="Sections">
        <button
          v-for="heading in rendered.headings"
          :key="heading.id"
          type="button"
          class="skill-toc-item"
          :class="`is-h${heading.level}`"
          @click="jump(heading.id)"
        >
          {{ heading.text }}
        </button>
      </nav>

      <article class="skill-body md" v-html="rendered.html" />
    </div>
  </div>
</template>

<style scoped>
.skill-page {
  display: flex;
  flex-direction: column;
  gap: 32px;
  width: 100%;
  padding: 32px 0 24px;
}

.skill-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 760px;
}

.skill-eyebrow {
  margin: 0;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.skill-title {
  margin: 0;
  font-family: var(--font-ui);
  font-size: var(--text-display);
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.2;
}

.skill-sub {
  margin: 0;
  color: var(--muted);
  font-size: var(--text-body);
  line-height: 1.6;
}

.skill-sub code,
.skill-body :deep(code) {
  font-family: var(--font-mono);
  font-size: 0.92em;
}

.skill-grid {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr);
  gap: 48px;
  align-items: start;
}

.skill-toc {
  position: sticky;
  top: 24px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-bottom: 24px;
}

.skill-toc-item {
  padding: 4px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  text-align: left;
  font-family: var(--font-ui);
  font-size: var(--text-small);
  line-height: 1.4;
  cursor: pointer;
  transition: color 120ms ease, background-color 120ms ease;
}

.skill-toc-item.is-h3 {
  padding-left: 20px;
  font-size: var(--text-caption);
}

.skill-toc-item:hover {
  background: var(--hover-fill);
  color: var(--ink);
}

.skill-body {
  min-width: 0;
  max-width: 820px;
}

.skill-body :deep(h1) {
  display: none;
}

.skill-body :deep(h2) {
  margin: 40px 0 12px;
  padding-top: 20px;
  border-top: 1px solid var(--line);
  font-family: var(--font-ui);
  font-size: var(--text-heading);
  font-weight: 500;
  letter-spacing: -0.01em;
}

.skill-body :deep(h2:first-of-type) {
  margin-top: 0;
  padding-top: 0;
  border-top: 0;
}

.skill-body :deep(h3) {
  margin: 24px 0 8px;
  font-family: var(--font-ui);
  font-size: var(--text-body);
  font-weight: 500;
}

.skill-body :deep(h4) {
  margin: 16px 0 6px;
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 500;
  color: var(--muted);
}

.skill-body :deep(p) {
  margin: 0 0 12px;
  color: var(--ink);
  font-size: var(--text-body);
  line-height: 1.7;
}

.skill-body :deep(ul),
.skill-body :deep(ol) {
  margin: 0 0 12px;
  padding-left: 18px;
  color: var(--ink);
  font-size: var(--text-body);
  line-height: 1.7;
}

.skill-body :deep(li) {
  margin-bottom: 4px;
}

.skill-body :deep(li::marker) {
  color: var(--muted);
}

.skill-body :deep(a) {
  color: var(--accent);
  text-decoration: none;
}

.skill-body :deep(a:hover) {
  text-decoration: underline;
}

.skill-body :deep(hr) {
  margin: 24px 0;
  border: 0;
  border-top: 1px solid var(--line);
}

.skill-body :deep(.md-code) {
  margin: 12px 0 16px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  overflow-x: auto;
}

.skill-body :deep(.md-code code) {
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.6;
  color: var(--ink);
  white-space: pre;
}

.skill-body :deep(.md-table) {
  margin: 12px 0 16px;
  overflow-x: auto;
}

.skill-body :deep(table) {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--text-small);
}

.skill-body :deep(th) {
  padding: 6px 10px 6px 0;
  border-bottom: 1px solid var(--line);
  color: var(--muted);
  text-align: left;
  font-weight: 500;
  font-size: var(--text-caption);
  white-space: nowrap;
}

.skill-body :deep(td) {
  padding: 7px 10px 7px 0;
  border-bottom: 1px solid var(--line);
  color: var(--ink);
  vertical-align: top;
}

.skill-body :deep(td:first-child) {
  white-space: nowrap;
}

@media (max-width: 900px) {
  .skill-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }

  .skill-toc {
    position: static;
    flex-direction: row;
    flex-wrap: wrap;
  }

  .skill-toc-item.is-h3 {
    display: none;
  }
}
</style>


