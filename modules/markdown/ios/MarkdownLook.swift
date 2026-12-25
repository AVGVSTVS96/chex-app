import SwiftUI
import Textual

// How the app draws markdown, from its own colors, sizes and corners rather than Textual's:
// headings as semibold body words, list marks and quotes in the secondary tone, code on the
// surface with the inner corner, links in the accent.
struct Look {
  var leading: CGFloat
  var gap: CGFloat
  var radius: CGFloat
  var color: Color
  var secondary: Color
  var edge: Color
  var surface: Color
  var accent: Color
  var progress: Color
  var ask: Color
  var danger: Color
}

extension Look: StructuredText.Style {
  var inlineStyle: InlineStyle {
    InlineStyle()
      .code(.monospaced, .fontScale(0.94))
      .strong(.fontWeight(.semibold))
      .link(.foregroundColor(accent))
  }

  var headingStyle: Heading { Heading(look: self) }
  var paragraphStyle: Paragraph { Paragraph(look: self) }
  var blockQuoteStyle: Quote { Quote(look: self) }
  var codeBlockStyle: Code { Code(look: self) }
  var listItemStyle: Item { Item(look: self) }
  var unorderedListMarker: Bullet { Bullet(look: self) }
  var orderedListMarker: Number { Number(look: self) }
  var tableStyle: Table { Table(look: self) }
  var tableCellStyle: Cell { Cell() }
  var thematicBreakStyle: StructuredText.DividerThematicBreakStyle { .divider }

  // Blocks sit a gap apart, and a list's items closer than that.
  fileprivate func spacing(_ level: Int) -> StructuredText.BlockSpacing {
    .init(top: level == 0 ? gap : gap * 2 / 3)
  }

  struct Heading: StructuredText.HeadingStyle {
    let look: Look
    func makeBody(configuration: Configuration) -> some View {
      configuration.label
        .fontWeight(.semibold)
        .lineSpacing(look.leading)
        .textual.blockSpacing(look.spacing(configuration.indentationLevel))
    }
  }

  struct Paragraph: StructuredText.ParagraphStyle {
    let look: Look
    func makeBody(configuration: Configuration) -> some View {
      configuration.label
        .lineSpacing(look.leading)
        .textual.blockSpacing(look.spacing(configuration.indentationLevel))
    }
  }

  struct Quote: StructuredText.BlockQuoteStyle {
    let look: Look
    func makeBody(configuration: Configuration) -> some View {
      configuration.label
        .foregroundStyle(look.secondary)
        .padding(.leading, 15)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(alignment: .leading) {
          Rectangle().fill(look.edge).frame(width: 3)
        }
    }
  }

  struct Code: StructuredText.CodeBlockStyle {
    let look: Look
    @ScaledMetric var head: CGFloat = 32
    func makeBody(configuration: Configuration) -> some View {
      Overflow {
        configuration.label
          .lineSpacing(3)
          .textual.fontScale(0.8)
          .monospaced()
          .fixedSize(horizontal: false, vertical: true)
          .padding(.horizontal, 14)
          .padding(.top, head + 2)
          .padding(.bottom, 12)
      }
      // Over the scrolling part: Textual's text selection takes every tap outside it.
      .overlay(alignment: .top) {
        HStack {
          Text(configuration.languageHint ?? "code")
            .font(.caption)
            .foregroundStyle(look.secondary)
          Spacer()
          CopyButton(label: "Copy code", color: look.secondary) {
            configuration.codeBlock.copyToPasteboard()
          }
        }
        .padding(.leading, 14)
        .frame(height: head)
      }
      .background(look.surface)
      .clipShape(RoundedRectangle(cornerRadius: look.radius, style: .continuous))
      .textual.blockSpacing(look.spacing(configuration.indentationLevel))
    }
  }

  // As wide as the message while its columns stay readable, and scrolling sideways past that.
  struct Table: StructuredText.TableStyle {
    let look: Look
    func makeBody(configuration: Configuration) -> some View {
      Overflow { state in
        Offer(width: { _, _ in state.containerWidth }) { configuration.label }
          .textual.tableOverlay { layout in
            Canvas { context, _ in
              for rule in layout.horizontalDividers() {
                context.fill(Path(rule), with: .color(look.secondary.opacity(0.3)))
              }
            }
          }
      }
      .textual.tableCellSpacing(horizontal: 20, vertical: 1)
      .textual.blockSpacing(look.spacing(configuration.indentationLevel))
    }
  }

  struct Cell: StructuredText.TableCellStyle {
    @ScaledMetric var narrowest: CGFloat = 104
    func makeBody(configuration: Configuration) -> some View {
      Offer(width: { ideal, offered in min(ideal, max(offered ?? ideal, narrowest)) }) {
        configuration.label
      }
      .fontWeight(configuration.row == 0 ? .semibold : .regular)
      .padding(.vertical, 8)
    }
  }

  struct Item: StructuredText.ListItemStyle {
    let look: Look
    func makeBody(configuration: Configuration) -> some View {
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        configuration.marker.foregroundStyle(look.secondary)
        configuration.block
      }
    }
  }

  struct Bullet: StructuredText.UnorderedListMarker {
    let look: Look
    func makeBody(configuration: Configuration) -> some View {
      Text("•").frame(minWidth: 14, alignment: .leading)
    }
  }

  struct Number: StructuredText.OrderedListMarker {
    let look: Look
    func makeBody(configuration: Configuration) -> some View {
      Text("\(configuration.ordinal).").monospacedDigit().frame(minWidth: 14, alignment: .leading)
    }
  }
}

// Offers its content a width chosen from the content's ideal one and the width offered here, and is as
// wide as the content then turns out, where a frame would cut it off.
private struct Offer: Layout {
  let width: (_ ideal: CGFloat, _ offered: CGFloat?) -> CGFloat?

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache _: inout ()) -> CGSize {
    guard let content = subviews.first else { return .zero }
    return content.sizeThatFits(offer(proposal, content))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache _: inout ()
  ) {
    guard let content = subviews.first else { return }
    content.place(at: bounds.origin, proposal: offer(proposal, content))
  }

  private func offer(_ proposal: ProposedViewSize, _ content: LayoutSubview) -> ProposedViewSize {
    let ideal = content.sizeThatFits(.unspecified).width
    return ProposedViewSize(width: width(ideal, proposal.width), height: nil)
  }
}

extension StructuredText.HighlighterTheme {
  init(_ look: Look) {
    let tones: [(Color, [TokenType])] = [
      (
        look.progress,
        [.keyword, .builtin, .boolean, .literal, .atrule, .important, .directive, .preprocessor]
      ),
      (look.accent, [.string, .char, .regex, .attributeValue, .url, .inserted]),
      (look.ask, [.number, .constant, .className, .attribute, .tag, .selector]),
      (look.secondary, [.comment, .blockComment, .docComment, .prolog, .punctuation, .operator]),
      (look.danger, [.deleted]),
    ]
    self.init(
      foregroundColor: DynamicColor(look.color),
      backgroundColor: DynamicColor(look.surface),
      tokenProperties: Dictionary(
        uniqueKeysWithValues: tones.flatMap { tone, types in
          types.map { ($0, AnyTextProperty(.foregroundColor(tone))) }
        })
    )
  }
}
