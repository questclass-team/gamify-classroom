namespace QuestClass.Core.Common.Api
{
    /// <summary>One page of a longer list.</summary>
    /// <param name="Items">The entries on this page; empty past the last page.</param>
    /// <param name="Total">How many entries match, on all pages together.</param>
    /// <param name="Page">The page number, from 1.</param>
    /// <param name="PageSize">The most entries a page has.</param>
    public sealed record PagedResponse<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize);
}
