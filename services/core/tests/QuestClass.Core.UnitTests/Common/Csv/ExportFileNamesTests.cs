using QuestClass.Core.Common.Csv;
using Shouldly;

namespace QuestClass.Core.UnitTests.Common.Csv
{
    public sealed class ExportFileNamesTests
    {
        [Theory]
        [InlineData("Algorytmy", "algorytmy")]
        [InlineData("  Bazy danych – środa (ŁÓDŹ) ", "bazy-danych-sroda-lodz")]
        [InlineData("Zażółć gęślą jaźń 2026/27", "zazolc-gesla-jazn-2026-27")]
        [InlineData("!!!", "grupa")]
        [InlineData("Группа", "grupa")]
        public void GroupSlug_ShouldKeepOnlyAsciiWords(string name, string expected)
        {
            ExportFileNames.GroupSlug(name).ShouldBe(expected);
        }

        [Fact]
        public void GroupSlug_ShouldBeAtMostSixtyCharactersWithoutATrailingDash()
        {
            ExportFileNames.GroupSlug(new string('a', 59) + " bcd").ShouldBe(new string('a', 59));
        }
    }
}
