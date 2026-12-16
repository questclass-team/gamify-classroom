using QuestClass.Core.Common.Game;
using Shouldly;

namespace QuestClass.Core.UnitTests.Common.Game
{
    public sealed class GameOptionsValidatorTests
    {
        private readonly GameOptionsValidator _validator = new();

        [Fact]
        public void Validate_Defaults_ShouldSucceedWithoutAToken()
        {
            _validator.Validate(null, new GameOptions()).Succeeded.ShouldBeTrue();
        }

        [Theory]
        [InlineData("")]
        [InlineData("game:8000")]
        [InlineData("/api/game")]
        [InlineData("ftp://game:8000")]
        public void Validate_AddressThatIsNotHttp_ShouldFail(string baseUrl)
        {
            var result = _validator.Validate(null, new GameOptions { BaseUrl = baseUrl });

            result.Failed.ShouldBeTrue();
            result.FailureMessage.ShouldContain("Game:BaseUrl");
        }
    }
}
