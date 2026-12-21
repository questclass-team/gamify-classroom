using QuestClass.Core.Features.SystemMessages.Publish;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.SystemMessages
{
    public sealed class PublishSystemMessageValidatorTests
    {
        private static readonly DateTimeOffset _tomorrow = DateTimeOffset.UtcNow.AddDays(1);

        private readonly PublishSystemMessageValidator _validator = new();

        [Theory]
        [InlineData("info")]
        [InlineData("warning")]
        public void Validate_WhenEverythingIsGiven_ShouldPass(string level)
        {
            _validator.Validate(new PublishSystemMessageRequest("Przerwa techniczna o 22:00.", level, _tomorrow))
                .IsValid.ShouldBeTrue();
        }

        [Fact]
        public void Validate_WhenTextHas300CharactersAfterTrimming_ShouldPass()
        {
            _validator.Validate(new PublishSystemMessageRequest($"  {new string('a', 300)}  ", "info", _tomorrow))
                .IsValid.ShouldBeTrue();
        }

        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData("   ")]
        public void Validate_WhenTextIsEmpty_ShouldFailOnText(string? text)
        {
            var error = _validator.Validate(new PublishSystemMessageRequest(text, "info", _tomorrow))
                .Errors.ShouldHaveSingleItem();

            error.PropertyName.ShouldBe("Text");
            error.ErrorMessage.ShouldBe("Text must be 1 to 300 characters.");
        }

        [Fact]
        public void Validate_WhenTextIsLongerThan300Characters_ShouldFailOnText()
        {
            _validator.Validate(new PublishSystemMessageRequest(new string('a', 301), "info", _tomorrow))
                .Errors.ShouldHaveSingleItem().PropertyName.ShouldBe("Text");
        }

        [Theory]
        [InlineData(null)]
        [InlineData("error")]
        [InlineData("Info")]
        public void Validate_WhenLevelIsNotInfoOrWarning_ShouldFailOnLevel(string? level)
        {
            var error = _validator.Validate(new PublishSystemMessageRequest("Tekst", level, _tomorrow))
                .Errors.ShouldHaveSingleItem();

            error.PropertyName.ShouldBe("Level");
            error.ErrorMessage.ShouldBe("Level must be \"info\" or \"warning\".");
        }

        [Fact]
        public void Validate_WhenExpiresAtIsMissing_ShouldFailOnExpiresAt()
        {
            _validator.Validate(new PublishSystemMessageRequest("Tekst", "info", null))
                .Errors.ShouldHaveSingleItem().PropertyName.ShouldBe("ExpiresAt");
        }
    }
}
