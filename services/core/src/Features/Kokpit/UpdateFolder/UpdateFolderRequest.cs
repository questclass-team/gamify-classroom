using QuestClass.Core.Common.Api;

namespace QuestClass.Core.Features.Kokpit.UpdateFolder
{
    /// <summary>Changes of a folder: only the properties sent change.</summary>
    /// <param name="Name">1–40 characters after trimming, unique among the caller's folders in any letter case.</param>
    /// <param name="Color">cobalt, iris, azure, lavender, rose or graphite.</param>
    public sealed record UpdateFolderRequest(Optional<string?> Name, Optional<string?> Color);
}
