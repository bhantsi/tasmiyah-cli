use super::arabic_art::PHRASE_ART;
use crate::phrases::PHRASES;
use unicode_width::UnicodeWidthStr;

#[test]
fn art_exists_for_every_phrase() {
    assert_eq!(PHRASE_ART.len(), PHRASES.len());
    for (i, s) in PHRASE_ART.iter().enumerate() {
        assert!(!s.is_empty(), "phrase {i}");
    }
}

#[test]
fn every_row_matches_declared_width() {
    for sizes in PHRASE_ART {
        for s in *sizes {
            for r in s.rows {
                assert_eq!(UnicodeWidthStr::width(*r), s.width);
            }
        }
    }
}

#[test]
fn sizes_are_largest_first() {
    for sizes in PHRASE_ART {
        for w in sizes.windows(2) {
            assert!(w[0].width > w[1].width);
        }
    }
}

#[test]
fn every_phrase_has_a_size_within_80_cols() {
    for (i, sizes) in PHRASE_ART.iter().enumerate() {
        assert!(sizes.iter().any(|s| s.width <= 80), "phrase {i}");
    }
}

#[test]
fn art_uses_only_braille_and_spaces() {
    for sizes in PHRASE_ART {
        for s in *sizes {
            for r in s.rows {
                assert!(r
                    .chars()
                    .all(|c| c == ' ' || ('\u{2801}'..='\u{28FF}').contains(&c)));
            }
        }
    }
}
