.SUFFIXES:
ifeq ($(strip $(PSL1GHT)),)
$(error "Please set PSL1GHT in your environment.")
endif

include $(PSL1GHT)/ppu_rules

TARGET		:=	mudslam3_boing_ps3
BUILD		:=	build
SOURCES		:=	src
INCLUDES	:=	src

TITLE		:=	MudSlam 3: The BOING
APPID		:=	MDSL00003
CONTENTID	:=	UP0001-MDSL00003_00-MUDSLAM3BOING003

CFLAGS		:=	-O2 -Wall $(MACHDEP) $(INCLUDE) \
			-I$(PORTLIBS)/include -I$(PORTLIBS)/include/SDL2

LDFLAGS		:=	$(MACHDEP) -Wl,-Map,$(notdir $@).map

LIBS		:=	-L$(PORTLIBS)/lib -lSDL2_mixer -lmikmod -lvorbisfile -lvorbis -logg -lFLAC -lmpg123 -lSDL2 \
			-lm -lgcm_sys -lrsx -lsysutil -lio -laudio -lrt -llv2

ifneq ($(BUILD),$(notdir $(CURDIR)))

export OUTPUT	:=	$(CURDIR)/$(TARGET)
export ICON0	:=	$(CURDIR)/ICON0.PNG
export SFOXML	:=	$(CURDIR)/sfo.xml
export PKGFILES	:=	$(CURDIR)/pkgfiles
export VPATH	:=	$(foreach dir,$(SOURCES),$(CURDIR)/$(dir))
export DEPSDIR	:=	$(CURDIR)/$(BUILD)
export BUILDDIR	:=	$(CURDIR)/$(BUILD)

CFILES		:=	$(foreach dir,$(SOURCES),$(notdir $(wildcard $(dir)/*.c)))
export OFILES	:=	$(CFILES:.c=.o)
export INCLUDE	:=	$(foreach dir,$(INCLUDES),-I$(CURDIR)/$(dir)) \
			$(foreach dir,$(LIBDIRS),-I$(dir)/include) \
			$(LIBPSL1GHT_INC)
export LIBPATHS	:=	$(LIBPSL1GHT_LIB)

.PHONY: $(BUILD) clean pkg

$(BUILD):
	@[ -d $@ ] || mkdir -p $@
	@$(MAKE) --no-print-directory -C $(BUILD) -f $(CURDIR)/Makefile

pkg: $(BUILD)
	@$(MAKE) --no-print-directory -C $(BUILD) -f $(CURDIR)/Makefile $(OUTPUT).pkg

clean:
	@rm -fr $(BUILD) $(TARGET).elf $(TARGET).self $(TARGET).fake.self $(TARGET).pkg $(TARGET).gnpdrm.pkg

else

DEPENDS := $(OFILES:.o=.d)

$(OUTPUT).elf: $(OFILES)
	@echo linking $(notdir $@)
	@$(CC) $(LDFLAGS) $(OFILES) $(LIBPATHS) $(LIBS) -o $@

-include $(DEPENDS)

endif
