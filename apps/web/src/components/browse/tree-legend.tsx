import styles from './tree.module.css';

/** What the marks of the repertoire tree mean. */
export function TreeLegend() {
  return (
    <div className={styles.legend} aria-hidden>
      <span>
        <i className={styles.dot} data-level="strong" /> Mastered
      </span>
      <span>
        <i className={styles.dot} data-level="learning" /> Learning
      </span>
      <span>
        <i className={styles.dot} data-level="weak" /> Weak
      </span>
      <span>
        <i className={styles.dot} data-level="new" /> New
      </span>
      <span>
        <span className={styles.dueMark} /> Due for practice
      </span>
      <span>
        <span className={styles.gapTag}>Gap</span> needs an answer
      </span>
    </div>
  );
}
