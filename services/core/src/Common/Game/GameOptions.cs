using Microsoft.Extensions.Options;

namespace QuestClass.Core.Common.Game
{
    /// <summary>How core reaches Game's internal endpoints (<c>Game__BaseUrl</c>, <c>Game__ServiceToken</c>).</summary>
    public sealed class GameOptions
    {
        public const string SectionName = "Game";

        /// <summary>Game's own address: nginx does not expose the internal endpoints.</summary>
        public string BaseUrl { get; set; } = "http://game:8000";

        /// <summary>The secret shared with Game (<c>GAME_SERVICE_TOKEN</c>); empty: no points are sent.</summary>
        public string ServiceToken { get; set; } = string.Empty;
    }

    public sealed class GameOptionsValidator : IValidateOptions<GameOptions>
    {
        public ValidateOptionsResult Validate(string? name, GameOptions options)
        {
            return Uri.TryCreate(options.BaseUrl, UriKind.Absolute, out var url)
                && (url.Scheme == Uri.UriSchemeHttp || url.Scheme == Uri.UriSchemeHttps)
                ? ValidateOptionsResult.Success
                : ValidateOptionsResult.Fail("Game:BaseUrl must be an absolute http(s) address, for example http://game:8000.");
        }
    }
}
