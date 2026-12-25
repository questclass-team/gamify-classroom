using System.Globalization;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Kokpit.Shared
{
    /// <summary>The rules of folders shared by creating, renaming and filling one.</summary>
    public static class FolderRules
    {
        private static readonly StringComparer _names =
            StringComparer.Create(CultureInfo.GetCultureInfo("pl-PL"), ignoreCase: true);

        public static string ColorMessage { get; } = $"The color must be one of {string.Join(", ", FolderColors.All)}.";

        /// <summary>Another of the folders has the name, in any letter case.</summary>
        public static bool IsNameTaken(string name, IEnumerable<GroupFolder> folders, Guid? exceptId = null)
        {
            return folders.Any(folder => folder.Id != exceptId && _names.Equals(folder.Name, name));
        }

        /// <summary>The position after the last group of the folder.</summary>
        public static int NextPosition(Guid folderId, IEnumerable<FolderGroup> groups)
        {
            return groups
                .Where(item => item.FolderId == folderId)
                .Select(item => item.Position + 1)
                .DefaultIfEmpty(0)
                .Max();
        }
    }
}
