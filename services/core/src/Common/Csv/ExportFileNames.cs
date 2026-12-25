using System.Globalization;
using System.Text;

namespace QuestClass.Core.Common.Csv
{
    /// <summary>Names of export files.</summary>
    public static class ExportFileNames
    {
        private const int SlugMaxLength = 60;

        /// <summary>
        /// A group's name as ASCII lowercase words joined by "-", at most 60 characters: "Bazy danych (śr.)" is
        /// "bazy-danych-sr". "grupa" when nothing is left. The same rule as <c>fileSlug</c> in the frontend.
        /// </summary>
        public static string GroupSlug(string name)
        {
            var slug = new StringBuilder();

            // Decomposed, "ą" is "a" and a mark that is dropped; "ł" is a letter of its own.
            foreach (var character in name.Normalize(NormalizationForm.FormD))
            {
                if (CharUnicodeInfo.GetUnicodeCategory(character) == UnicodeCategory.NonSpacingMark)
                {
                    continue;
                }

                var letter = character is 'ł' or 'Ł' ? 'l' : char.ToLowerInvariant(character);

                if (char.IsAsciiLetterOrDigit(letter))
                {
                    slug.Append(letter);
                }
                else if (slug.Length > 0 && slug[^1] != '-')
                {
                    slug.Append('-');
                }
            }

            if (slug.Length > SlugMaxLength)
            {
                slug.Length = SlugMaxLength;
            }

            var result = slug.ToString().TrimEnd('-');

            return result.Length == 0 ? "grupa" : result;
        }
    }
}
